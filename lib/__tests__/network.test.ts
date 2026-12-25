import { describe, expect, it } from "vitest";
import { isNavigatorOnline } from "@/lib/network";

describe("isNavigatorOnline", () => {
  it("is online when the browser says so", () => expect(isNavigatorOnline({ onLine: true })).toBe(true));
  it("is offline only when the browser explicitly says false", () => expect(isNavigatorOnline({ onLine: false })).toBe(false));

  it("treats Node's server-side `navigator` (no onLine) as online — the cause of the hydration mismatch", () => {
    expect(isNavigatorOnline({})).toBe(true);
    expect(isNavigatorOnline({ onLine: undefined })).toBe(true);
  });

  it("treats a missing navigator as online", () => {
    expect(isNavigatorOnline(undefined)).toBe(true);
    expect(isNavigatorOnline(null)).toBe(true);
  });

  it("matches what this very runtime reports on the server", () => {
    // On Node >= 21 `navigator` exists without `onLine`; the helper must still say online.
    expect(isNavigatorOnline(typeof navigator === "undefined" ? undefined : navigator)).toBe(true);
  });
});
