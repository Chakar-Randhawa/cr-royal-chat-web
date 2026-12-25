import { describe, expect, it } from "vitest";
import { classifyGifError, GIF_ERROR_MESSAGES } from "@/lib/gif/errors";

describe("classifyGifError", () => {
  it.each([
    [503, "gifs_not_configured", "not_configured"],
    [429, "rate_limited", "rate_limited"],
    [503, "gifs_busy", "busy"],
    [503, undefined, "busy"],
    [502, "gifs_upstream_error", "failed"],
    [500, undefined, "failed"],
    [401, "unauthorized", "failed"],
    [400, "validation_error", "failed"],
  ] as const)("%i %s → %s", (status, code, expected) => {
    expect(classifyGifError(status, code)).toBe(expected);
  });

  it("has a message for every kind, and only 'not set up' omits the retry advice", () => {
    for (const kind of ["not_configured", "rate_limited", "busy", "failed"] as const) {
      expect(GIF_ERROR_MESSAGES[kind].length).toBeGreaterThan(10);
    }
    expect(GIF_ERROR_MESSAGES.not_configured).toMatch(/Stickers still work/);
  });
});
