import type { MessageMedia } from "@/lib/chat-types";

/**
 * GIPHY adapter: builds request URLs and turns the provider's JSON into
 * the small shape the picker needs. Pure functions only (no fetch, no
 * env), so they are unit-tested against the documented response shape.
 *
 * Why GIPHY: Google shut the Tenor API down on 30 June 2026. The mapper
 * is the only provider-specific code; swapping providers means replacing
 * this file, the CDN pattern below and the matching rule in the database
 * (migration 0015).
 */

/** Where a GIF url may point. Mirrors the `gif` rule in migration 0015 (a test keeps them identical). */
export const GIF_URL_PATTERN = /^https:\/\/(media[0-9]*|i)\.giphy\.com\//;

export const GIF_PAGE_SIZE = 24;
/** GIPHY does not serve results past this offset. */
export const GIPHY_MAX_OFFSET = 499;

export const GIPHY_RATINGS = ["y", "g", "pg", "pg-13", "r"] as const;
export type GiphyRating = (typeof GIPHY_RATINGS)[number];

export interface GifItem {
  id: string;
  title: string;
  /** The rendition that is sent in a message. */
  url: string;
  /** A smaller rendition for the picker grid. */
  previewUrl: string;
  width: number;
  height: number;
  /** Bytes, when the provider says; 0 otherwise. */
  size: number;
}

export interface GifPage {
  items: GifItem[];
  /** Offset to request next, or null when there is nothing more. */
  nextOffset: number | null;
}

export function parseRating(value: string | undefined): GiphyRating {
  const normalised = value?.trim().toLowerCase();
  return (GIPHY_RATINGS as readonly string[]).includes(normalised ?? "") ? (normalised as GiphyRating) : "pg";
}

interface BuildUrlOptions {
  baseUrl: string;
  apiKey: string;
  /** Empty or undefined → trending. */
  query?: string;
  offset: number;
  limit: number;
  rating: GiphyRating;
}

export function buildGiphyUrl({ baseUrl, apiKey, query, offset, limit, rating }: BuildUrlOptions): string {
  const trimmed = query?.trim();
  const url = new URL(`${baseUrl.replace(/\/+$/, "")}/v1/gifs/${trimmed ? "search" : "trending"}`);
  url.searchParams.set("api_key", apiKey);
  if (trimmed) url.searchParams.set("q", trimmed);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("offset", String(offset));
  url.searchParams.set("rating", rating);
  return url.toString();
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** GIPHY sends numbers as strings ("200"); accept either. */
function toPositiveInt(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isInteger(n) && n > 0 && n <= 4000 ? n : null;
}

function allowedUrl(value: unknown): string | null {
  return typeof value === "string" && GIF_URL_PATTERN.test(value) ? value : null;
}

/**
 * Maps a GIPHY search/trending response. Anything malformed or pointing
 * outside GIPHY's CDN is dropped rather than passed through: the
 * database would reject such a message anyway, and the picker must never
 * offer something that cannot be sent.
 */
export function mapGiphyResponse(json: unknown): GifPage {
  if (!isObject(json) || !Array.isArray(json.data)) return { items: [], nextOffset: null };

  const items: GifItem[] = [];
  for (const raw of json.data) {
    if (!isObject(raw) || typeof raw.id !== "string" || !isObject(raw.images)) continue;

    const main = raw.images.fixed_height;
    if (!isObject(main)) continue;

    const url = allowedUrl(main.url);
    const width = toPositiveInt(main.width);
    const height = toPositiveInt(main.height);
    if (!url || !width || !height) continue;

    const small = isObject(raw.images.fixed_height_small) ? allowedUrl(raw.images.fixed_height_small.url) : null;
    const size = Number(main.size);

    items.push({
      id: raw.id,
      title: typeof raw.title === "string" ? raw.title.trim().slice(0, 120) : "",
      url,
      previewUrl: small ?? url,
      width,
      height,
      size: Number.isFinite(size) && size > 0 ? Math.floor(size) : 0,
    });
  }

  let nextOffset: number | null = null;
  if (isObject(json.pagination)) {
    const offset = Number(json.pagination.offset);
    const count = Number(json.pagination.count);
    const total = Number(json.pagination.total_count);
    if (Number.isFinite(offset) && Number.isFinite(count) && Number.isFinite(total) && count > 0) {
      const next = offset + count;
      if (next < total && next <= GIPHY_MAX_OFFSET) nextOffset = next;
    }
  }

  return { items, nextOffset };
}

/** The media a picked GIF is sent as. */
export function gifToMedia(gif: GifItem): MessageMedia {
  return {
    url: gif.url,
    type: "image/gif",
    size: gif.size,
    width: gif.width,
    height: gif.height,
    kind: "gif",
    alt: gif.title || "GIF",
  };
}
