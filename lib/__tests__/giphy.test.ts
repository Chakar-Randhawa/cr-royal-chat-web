import { describe, expect, it } from "vitest";
import {
  GIF_URL_PATTERN,
  buildGiphyUrl,
  gifToMedia,
  mapGiphyResponse,
  parseRating,
  type GifItem,
} from "@/lib/gif/giphy";
import { TtlCache } from "@/lib/gif/cache";

/** Shaped like GIPHY's documented GIF object: renditions under `images`, numbers as strings. */
function gif(overrides: Record<string, unknown> = {}) {
  return {
    type: "gif",
    id: "abc123",
    title: "  happy dance GIF  ",
    rating: "g",
    images: {
      fixed_height: { url: "https://media3.giphy.com/media/abc123/200.gif", width: "356", height: "200", size: "123456" },
      fixed_height_small: { url: "https://media3.giphy.com/media/abc123/100.gif", width: "178", height: "100", size: "40000" },
      original: { url: "https://media3.giphy.com/media/abc123/giphy.gif", width: "480", height: "270" },
    },
    ...overrides,
  };
}

describe("buildGiphyUrl", () => {
  const base = { baseUrl: "https://api.giphy.com", apiKey: "KEY", offset: 24, limit: 24, rating: "pg" as const };

  it("uses search with an encoded query", () => {
    const url = new URL(buildGiphyUrl({ ...base, query: "  cat & dog  " }));
    expect(url.pathname).toBe("/v1/gifs/search");
    expect(url.searchParams.get("q")).toBe("cat & dog");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ api_key: "KEY", limit: "24", offset: "24", rating: "pg" });
  });

  it("uses trending when the query is empty or blank", () => {
    for (const query of [undefined, "", "   "]) {
      const url = new URL(buildGiphyUrl({ ...base, query }));
      expect(url.pathname).toBe("/v1/gifs/trending");
      expect(url.searchParams.has("q")).toBe(false);
    }
  });

  it("tolerates a trailing slash on the base url", () => {
    expect(buildGiphyUrl({ ...base, baseUrl: "http://127.0.0.1:1234///" })).toMatch(/^http:\/\/127\.0\.0\.1:1234\/v1\/gifs\/trending\?/);
  });
});

describe("parseRating", () => {
  it("accepts the five GIPHY ratings, any case", () => {
    for (const r of ["y", "g", "pg", "pg-13", "r"]) expect(parseRating(r.toUpperCase())).toBe(r);
  });
  it("falls back to pg for anything else", () => {
    for (const r of [undefined, "", "x-rated", "nc-17"]) expect(parseRating(r)).toBe("pg");
  });
});

describe("mapGiphyResponse", () => {
  it("maps a documented response", () => {
    const page = mapGiphyResponse({ data: [gif()], pagination: { total_count: 100, count: 24, offset: 0 }, meta: { status: 200 } });
    expect(page.items).toEqual([
      {
        id: "abc123",
        title: "happy dance GIF",
        url: "https://media3.giphy.com/media/abc123/200.gif",
        previewUrl: "https://media3.giphy.com/media/abc123/100.gif",
        width: 356,
        height: 200,
        size: 123456,
      },
    ]);
    expect(page.nextOffset).toBe(24);
  });

  it("falls back to the main rendition when there is no small one", () => {
    const g = gif();
    delete (g.images as Record<string, unknown>).fixed_height_small;
    expect(mapGiphyResponse({ data: [g] }).items[0]?.previewUrl).toBe("https://media3.giphy.com/media/abc123/200.gif");
  });

  it("drops anything that points outside GIPHY's CDN", () => {
    const evil = gif({ id: "evil", images: { fixed_height: { url: "https://evil.example/x.gif", width: "10", height: "10" } } });
    const lookalike = gif({ id: "look", images: { fixed_height: { url: "https://media.giphy.com.evil.example/x.gif", width: "10", height: "10" } } });
    const http = gif({ id: "http", images: { fixed_height: { url: "http://media.giphy.com/x.gif", width: "10", height: "10" } } });
    expect(mapGiphyResponse({ data: [evil, lookalike, http, gif()] }).items.map((i) => i.id)).toEqual(["abc123"]);
  });

  it("does not let an evil preview url through (falls back to the vetted main url)", () => {
    const g = gif();
    (g.images as Record<string, { url: string }>).fixed_height_small!.url = "https://evil.example/p.gif";
    expect(mapGiphyResponse({ data: [g] }).items[0]?.previewUrl).toBe("https://media3.giphy.com/media/abc123/200.gif");
  });

  it("skips malformed items without failing the page", () => {
    const items = mapGiphyResponse({
      data: [null, 5, "x", {}, { id: 1 }, { id: "a" }, { id: "b", images: {} }, gif({ id: "no-dims", images: { fixed_height: { url: "https://media.giphy.com/a.gif" } } }), gif({ id: "ok" })],
    }).items;
    expect(items.map((i) => i.id)).toEqual(["ok"]);
  });

  it("rejects absurd or non-positive dimensions", () => {
    for (const dims of [{ width: "0", height: "10" }, { width: "-5", height: "10" }, { width: "99999", height: "10" }, { width: "1.5", height: "10" }, { width: "abc", height: "10" }]) {
      const g = gif({ images: { fixed_height: { url: "https://media.giphy.com/a.gif", ...dims } } });
      expect(mapGiphyResponse({ data: [g] }).items).toEqual([]);
    }
  });

  it("copes with non-objects and a missing data array", () => {
    for (const bad of [null, undefined, 5, "x", [], {}, { data: "nope" }]) {
      expect(mapGiphyResponse(bad)).toEqual({ items: [], nextOffset: null });
    }
  });

  it("truncates a very long title", () => {
    expect(mapGiphyResponse({ data: [gif({ title: "x".repeat(500) })] }).items[0]?.title).toHaveLength(120);
  });

  describe("pagination", () => {
    const page = (offset: number, count: number, total: number) =>
      mapGiphyResponse({ data: [gif()], pagination: { offset, count, total_count: total } }).nextOffset;

    it("points to the next page while results remain", () => expect(page(0, 24, 100)).toBe(24));
    it("stops at the end of the results", () => expect(page(96, 4, 100)).toBeNull());
    it("stops on an empty page", () => expect(page(24, 0, 100)).toBeNull());
    it("allows exactly the last reachable offset (499)", () => expect(page(475, 24, 10_000)).toBe(499));
    it("never goes past GIPHY's maximum offset", () => {
      expect(page(476, 24, 10_000)).toBeNull(); // next would be 500
      expect(page(499, 24, 10_000)).toBeNull();
    });
    it("is null without pagination data", () => expect(mapGiphyResponse({ data: [gif()] }).nextOffset).toBeNull());
  });
});

describe("gifToMedia", () => {
  const item: GifItem = { id: "a", title: "cat", url: "https://media1.giphy.com/a.gif", previewUrl: "p", width: 200, height: 100, size: 5 };

  it("produces media the database accepts", () => {
    const media = gifToMedia(item);
    expect(media).toEqual({ url: item.url, type: "image/gif", size: 5, width: 200, height: 100, kind: "gif", alt: "cat" });
    expect(media.url).toMatch(GIF_URL_PATTERN);
  });
  it("falls back to a generic alt text", () => {
    expect(gifToMedia({ ...item, title: "" }).alt).toBe("GIF");
  });
});

describe("GIF_URL_PATTERN", () => {
  it.each([
    ["https://media.giphy.com/media/x/200.gif", true],
    ["https://media0.giphy.com/x.gif", true],
    ["https://media4.giphy.com/x.gif", true],
    ["https://i.giphy.com/x.gif", true],
    ["http://media.giphy.com/x.gif", false],
    ["https://giphy.com/x.gif", false],
    ["https://media.giphy.com.evil.example/x.gif", false],
    ["https://evilgiphy.com/x.gif", false],
    ["https://user@media.giphy.com/x.gif", false],
    ["//media.giphy.com/x.gif", false],
  ])("%s → %s", (url, ok) => {
    expect(GIF_URL_PATTERN.test(url)).toBe(ok);
  });
});

describe("TtlCache", () => {
  it("returns a value until its ttl passes", () => {
    let now = 1_000;
    const cache = new TtlCache<string>(10, () => now);
    cache.set("k", "v", 100);
    expect(cache.get("k")).toBe("v");
    now = 1_099;
    expect(cache.get("k")).toBe("v");
    now = 1_100;
    expect(cache.get("k")).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it("evicts the oldest entry when full", () => {
    const cache = new TtlCache<number>(2);
    cache.set("a", 1, 1000);
    cache.set("b", 2, 1000);
    cache.set("c", 3, 1000);
    expect(cache.get("a")).toBeUndefined();
    expect([cache.get("b"), cache.get("c")]).toEqual([2, 3]);
  });

  it("re-setting a key refreshes its position and ttl", () => {
    let now = 0;
    const cache = new TtlCache<number>(2, () => now);
    cache.set("a", 1, 100);
    cache.set("b", 2, 100);
    now = 50;
    cache.set("a", 11, 100); // a is now the newest
    cache.set("c", 3, 100); // evicts b, not a
    expect(cache.get("a")).toBe(11);
    expect(cache.get("b")).toBeUndefined();
  });
});
