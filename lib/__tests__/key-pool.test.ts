import { describe, expect, it } from "vitest";
import { parseKeyPool } from "@/lib/key-pool";

describe("parseKeyPool", () => {
  it("splits on newlines and commas, trims, drops empties", () => {
    expect(parseKeyPool(" a ,b\n\n c ,, \n")).toEqual(["a", "b", "c"]);
  });

  it("removes duplicates keeping first occurrence order", () => {
    expect(parseKeyPool("a,b,a,c,b")).toEqual(["a", "b", "c"]);
  });

  it("falls back to the legacy single-key variable only when the pool is empty", () => {
    expect(parseKeyPool(undefined, "legacy")).toEqual(["legacy"]);
    expect(parseKeyPool("   ,\n", "legacy")).toEqual(["legacy"]);
    expect(parseKeyPool("pool1,pool2", "legacy")).toEqual(["pool1", "pool2"]);
  });

  it("returns an empty list when nothing is configured", () => {
    expect(parseKeyPool(undefined, undefined)).toEqual([]);
    expect(parseKeyPool("", "")).toEqual([]);
  });
});
