import { describe, expect, it } from "vitest";
import {
  isAblyQuotaError,
  keyNameOf,
  parseAblyKeys,
  pickAblyKey,
  sanitizeExcludedNames,
} from "@/lib/ably/key-selection";

describe("keyNameOf", () => {
  it("returns the public key name", () => {
    expect(keyNameOf("app.key1:secretvalue")).toBe("app.key1");
  });
  it("rejects malformed keys", () => {
    expect(keyNameOf("nocolon")).toBeNull();
    expect(keyNameOf(":secret")).toBeNull();
    expect(keyNameOf("name:")).toBeNull();
  });
});

describe("parseAblyKeys", () => {
  it("parses a pool, drops malformed entries and duplicate names", () => {
    const entries = parseAblyKeys("app.k1:s1\nbroken\napp.k2:s2, app.k1:other");
    expect(entries.map((e) => e.name)).toEqual(["app.k1", "app.k2"]);
  });
  it("falls back to the legacy single key", () => {
    expect(parseAblyKeys(undefined, "app.k1:s1").map((e) => e.name)).toEqual(["app.k1"]);
  });
  it("returns nothing when unconfigured", () => {
    expect(parseAblyKeys(undefined, undefined)).toEqual([]);
  });
});

describe("pickAblyKey", () => {
  const entries = parseAblyKeys("app.k1:s1,app.k2:s2,app.k3:s3");

  it("prefers the first key when nothing is excluded", () => {
    expect(pickAblyKey(entries, [])?.entry.name).toBe("app.k1");
  });
  it("skips excluded keys in configured order", () => {
    expect(pickAblyKey(entries, ["app.k1"])?.entry.name).toBe("app.k2");
    expect(pickAblyKey(entries, ["app.k1", "app.k2"])?.entry.name).toBe("app.k3");
  });
  it("returns the first key flagged allExcluded when every key is excluded", () => {
    const result = pickAblyKey(entries, ["app.k1", "app.k2", "app.k3"]);
    expect(result?.entry.name).toBe("app.k1");
    expect(result?.allExcluded).toBe(true);
  });
  it("returns null with no keys", () => {
    expect(pickAblyKey([], [])).toBeNull();
  });
});

describe("sanitizeExcludedNames", () => {
  it("accepts only an array of reasonable strings", () => {
    expect(sanitizeExcludedNames("nope")).toEqual([]);
    expect(sanitizeExcludedNames(null)).toEqual([]);
    expect(sanitizeExcludedNames([1, {}, " a ", "a", "", "b"])).toEqual(["a", "b"]);
  });
  it("caps length of list and of each name", () => {
    const many = Array.from({ length: 100 }, (_, i) => `k${i}`);
    expect(sanitizeExcludedNames(many)).toHaveLength(16);
    expect(sanitizeExcludedNames(["x".repeat(129)])).toEqual([]);
  });
});

describe("isAblyQuotaError", () => {
  it("matches HTTP 429 and Ably 429xx codes", () => {
    expect(isAblyQuotaError({ statusCode: 429 })).toBe(true);
    expect(isAblyQuotaError({ code: 42910 })).toBe(true);
    expect(isAblyQuotaError({ code: 42900 })).toBe(true);
    expect(isAblyQuotaError({ code: 42999 })).toBe(true);
  });
  it("does not match ordinary auth / network errors", () => {
    expect(isAblyQuotaError({ code: 40142, statusCode: 401 })).toBe(false);
    expect(isAblyQuotaError({ code: 80003, statusCode: 503 })).toBe(false);
    expect(isAblyQuotaError({ code: 43000 })).toBe(false);
    expect(isAblyQuotaError(undefined)).toBe(false);
    expect(isAblyQuotaError(null)).toBe(false);
  });
});
