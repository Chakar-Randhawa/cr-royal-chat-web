import { NextResponse, type NextRequest } from "next/server";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { TtlCache } from "@/lib/gif/cache";
import {
  GIF_PAGE_SIZE,
  GIPHY_MAX_OFFSET,
  buildGiphyUrl,
  mapGiphyResponse,
  parseRating,
  type GifPage,
} from "@/lib/gif/giphy";

/**
 * GET /api/gifs?q=<search>&offset=<n>
 *
 * Server-side proxy for GIF search ("trending" when `q` is empty). The
 * API key never reaches the browser, every request is tied to a signed-in
 * user and rate-limited, and results are cached because the free GIPHY
 * key is tiny (a few dozen calls an hour for the whole app).
 *
 * Privacy trade-off, stated plainly: searches are made by this server (the
 * provider sees the server, not the user), but the chosen GIF is then
 * loaded by the recipient's browser straight from GIPHY's CDN, so GIPHY
 * can see that browser's IP address.
 */

const MAX_QUERY_LENGTH = 80;
const UPSTREAM_TIMEOUT_MS = 8_000;
const SEARCH_TTL_MS = 5 * 60_000;
const TRENDING_TTL_MS = 15 * 60_000;

const cache = new TtlCache<GifPage>(200);

export async function GET(request: NextRequest) {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // Checked after authentication so anonymous callers learn nothing about configuration.
  const apiKey = process.env.GIPHY_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "gifs_not_configured" }, { status: 503 });
  }

  const params = request.nextUrl.searchParams;
  // eslint-disable-next-line no-control-regex
  const query = (params.get("q") ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  const offsetParam = params.get("offset");
  const offset = offsetParam === null ? 0 : Number(offsetParam);

  if (query.length > MAX_QUERY_LENGTH || !Number.isInteger(offset) || offset < 0 || offset > GIPHY_MAX_OFFSET) {
    return NextResponse.json({ error: "validation_error" }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { data: withinLimit } = await admin.rpc("check_rate_limit", {
    p_bucket: "gif_search",
    p_identifier: user.id,
    p_max_attempts: 40,
    p_window: "1 minute",
  });
  if (!withinLimit) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const rating = parseRating(process.env.GIPHY_RATING);
  const cacheKey = `${rating}|${query.toLowerCase()}|${offset}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return NextResponse.json(cached, { headers: { "Cache-Control": "private, max-age=60" } });
  }

  const upstreamUrl = buildGiphyUrl({
    baseUrl: process.env.GIPHY_API_BASE_URL || "https://api.giphy.com",
    apiKey,
    query,
    offset,
    limit: GIF_PAGE_SIZE,
    rating,
  });

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), cache: "no-store" });
  } catch {
    // Timeout or network failure. Deliberately not logged with the URL: it contains the API key.
    return NextResponse.json({ error: "gifs_upstream_error" }, { status: 502 });
  }

  if (upstream.status === 429) {
    return NextResponse.json({ error: "gifs_busy" }, { status: 503 });
  }
  if (!upstream.ok) {
    return NextResponse.json({ error: "gifs_upstream_error" }, { status: 502 });
  }

  let page: GifPage;
  try {
    page = mapGiphyResponse(await upstream.json());
  } catch {
    return NextResponse.json({ error: "gifs_upstream_error" }, { status: 502 });
  }

  cache.set(cacheKey, page, query ? SEARCH_TTL_MS : TRENDING_TTL_MS);
  return NextResponse.json(page, { headers: { "Cache-Control": "private, max-age=60" } });
}
