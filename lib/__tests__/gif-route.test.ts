import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  rpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: () => ({ auth: { getUser: async () => ({ data: { user: mocks.user } }) } }),
  createAdminSupabaseClient: () => ({ rpc: mocks.rpc }),
}));

import { GET } from "@/app/api/gifs/route";

const UPSTREAM_OK = {
  data: [
    {
      id: "g1",
      title: "dance",
      images: { fixed_height: { url: "https://media2.giphy.com/media/g1/200.gif", width: "300", height: "200", size: "1000" } },
    },
  ],
  pagination: { offset: 0, count: 1, total_count: 50 },
};

let counter = 0;
/** A query no earlier test used, so the route's module-level cache cannot serve it. */
const freshQuery = () => `q${++counter}-${Math.random().toString(36).slice(2)}`;
const request = (qs: string) => new NextRequest(`http://localhost/api/gifs${qs}`);
const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  mocks.user = { id: "user-1" };
  mocks.rpc.mockReset().mockResolvedValue({ data: true, error: null });
  process.env.GIPHY_API_KEY = "SECRET-KEY";
  delete process.env.GIPHY_RATING;
  delete process.env.GIPHY_API_BASE_URL;
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GIPHY_API_KEY;
});

describe("GET /api/gifs", () => {
  it("requires a signed-in user and reveals nothing about configuration to others", async () => {
    mocks.user = null;
    delete process.env.GIPHY_API_KEY;
    expect((await GET(request(""))).status).toBe(401);
  });

  it("reports 503 when no API key is configured", async () => {
    delete process.env.GIPHY_API_KEY;
    const res = await GET(request(`?q=${freshQuery()}`));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("gifs_not_configured");
  });

  it.each([
    ["an over-long query", `?q=${"x".repeat(81)}`],
    ["a negative offset", "?offset=-1"],
    ["a fractional offset", "?offset=1.5"],
    ["a non-numeric offset", "?offset=abc"],
    ["an offset beyond GIPHY's limit", "?offset=500"],
  ])("rejects %s before spending any quota", async (_label, qs) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET(request(qs))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("is rate limited per user and never calls the provider when limited", async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET(request(`?q=${freshQuery()}`))).status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith("check_rate_limit", expect.objectContaining({ p_bucket: "gif_search", p_identifier: "user-1" }));
  });

  it("returns mapped items from the provider", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(UPSTREAM_OK));
    vi.stubGlobal("fetch", fetchMock);
    const res = await GET(request(`?q=${freshQuery()}&offset=0`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      items: [{ id: "g1", title: "dance", url: "https://media2.giphy.com/media/g1/200.gif", previewUrl: "https://media2.giphy.com/media/g1/200.gif", width: 300, height: 200, size: 1000 }],
      nextOffset: 1,
    });
  });

  it("asks for trending when there is no query, search otherwise, with rating and key", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => jsonResponse(UPSTREAM_OK));
    vi.stubGlobal("fetch", fetchMock);
    process.env.GIPHY_RATING = "g";

    await GET(request("?offset=48&x=trending-case"));
    const trending = new URL(fetchMock.mock.calls[0]![0] as string);
    expect(trending.pathname).toBe("/v1/gifs/trending");
    expect(trending.searchParams.get("offset")).toBe("48");
    expect(trending.searchParams.get("rating")).toBe("g");
    expect(trending.searchParams.get("api_key")).toBe("SECRET-KEY");

    const q = freshQuery();
    await GET(request(`?q=${q}`));
    expect(new URL(fetchMock.mock.calls[1]![0] as string).pathname).toBe("/v1/gifs/search");
  });

  it("honours an alternative provider base url", async () => {
    process.env.GIPHY_API_BASE_URL = "http://127.0.0.1:9999";
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(UPSTREAM_OK));
    vi.stubGlobal("fetch", fetchMock);
    await GET(request(`?q=${freshQuery()}`));
    expect(String(fetchMock.mock.calls[0]![0])).toMatch(/^http:\/\/127\.0\.0\.1:9999\/v1\/gifs\/search\?/);
  });

  it("caches repeat searches (case-insensitively) so quota is not spent twice", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => jsonResponse(UPSTREAM_OK));
    vi.stubGlobal("fetch", fetchMock);
    const q = freshQuery();
    await GET(request(`?q=${q}`));
    await GET(request(`?q=${q.toUpperCase()}`));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // …but a different page is a different request.
    await GET(request(`?q=${q}&offset=24`));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("still enforces the rate limit on cached answers", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => jsonResponse(UPSTREAM_OK)));
    const q = freshQuery();
    await GET(request(`?q=${q}`));
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    expect((await GET(request(`?q=${q}`))).status).toBe(429);
  });

  it("maps provider throttling to 503 and other failures to 502, without caching them", async () => {
    const q = freshQuery();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 429))
      .mockResolvedValueOnce(jsonResponse({}, 500))
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(new Response("not json", { status: 200 }))
      .mockResolvedValueOnce(jsonResponse(UPSTREAM_OK));
    vi.stubGlobal("fetch", fetchMock);

    const statuses = [];
    for (let i = 0; i < 4; i += 1) statuses.push((await GET(request(`?q=${q}`))).status);
    expect(statuses).toEqual([503, 502, 502, 502]);
    expect((await GET(request(`?q=${q}`))).status).toBe(200); // failures were not cached
  });

  it("never leaks the API key in any response body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("boom with SECRET-KEY inside")));
    const res = await GET(request(`?q=${freshQuery()}`));
    expect(await res.text()).not.toContain("SECRET-KEY");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(UPSTREAM_OK)));
    expect(await (await GET(request(`?q=${freshQuery()}`))).text()).not.toContain("SECRET-KEY");
  });

  it("drops results that point outside GIPHY's CDN", async () => {
    const evil = { data: [{ id: "x", images: { fixed_height: { url: "https://evil.example/x.gif", width: "1", height: "1" } } }] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(evil)));
    expect((await (await GET(request(`?q=${freshQuery()}`))).json()).items).toEqual([]);
  });
});
