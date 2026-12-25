import { describe, expect, it, vi } from "vitest";
import { AllKeysExhaustedError, FailoverPool, withKeyFailover } from "@/lib/failover-pool";

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

const retryable = (e: unknown) => e instanceof Error && e.message === "quota";

describe("FailoverPool", () => {
  it("lists every key exactly once and rotates the starting key round-robin", () => {
    const pool = new FailoverPool(["a", "b", "c"]);
    expect(pool.orderedKeys()).toEqual(["a", "b", "c"]);
    expect(pool.orderedKeys()).toEqual(["b", "c", "a"]);
    expect(pool.orderedKeys()).toEqual(["c", "a", "b"]);
    expect(pool.orderedKeys()).toEqual(["a", "b", "c"]);
  });

  it("moves a failed key to the back instead of dropping it", () => {
    const c = clock();
    const pool = new FailoverPool(["a", "b"], { now: c.now });
    pool.markFailure("a");
    const order = pool.orderedKeys();
    expect(order).toEqual(["b", "a"]);
    expect(new Set(order).size).toBe(2);
  });

  it("recovers a key exactly when its cooldown elapses", () => {
    const c = clock();
    const pool = new FailoverPool(["a", "b"], { now: c.now, baseCooldownMs: 30_000 });
    pool.markFailure("a");
    expect(pool.cooldownRemainingMs("a")).toBe(30_000);
    c.advance(29_999);
    expect(pool.cooldownRemainingMs("a")).toBe(1);
    c.advance(1);
    expect(pool.cooldownRemainingMs("a")).toBe(0);
  });

  it("doubles the cooldown on consecutive failures up to the cap", () => {
    const c = clock();
    const pool = new FailoverPool(["a"], {
      now: c.now,
      baseCooldownMs: 1_000,
      maxCooldownMs: 4_000,
    });
    const observed: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      pool.markFailure("a");
      observed.push(pool.cooldownRemainingMs("a"));
    }
    expect(observed).toEqual([1_000, 2_000, 4_000, 4_000, 4_000]);
  });

  it("markSuccess clears the failure streak and the cooldown", () => {
    const c = clock();
    const pool = new FailoverPool(["a"], { now: c.now, baseCooldownMs: 1_000 });
    pool.markFailure("a");
    pool.markFailure("a");
    expect(pool.cooldownRemainingMs("a")).toBe(2_000);
    pool.markSuccess("a");
    expect(pool.cooldownRemainingMs("a")).toBe(0);
    pool.markFailure("a"); // streak restarted: back to the base cooldown, not 4s
    expect(pool.cooldownRemainingMs("a")).toBe(1_000);
  });

  it("keeps a cooling key out of the healthy front of the order until it recovers", () => {
    const c = clock();
    const pool = new FailoverPool(["a", "b"], { now: c.now, baseCooldownMs: 30_000 });
    pool.markFailure("a");
    for (let i = 0; i < 4; i += 1) {
      expect(pool.orderedKeys()[0]).toBe("b"); // a never leads while cooling
    }
    c.advance(30_000);
    const leaders = new Set([pool.orderedKeys()[0], pool.orderedKeys()[0]]);
    expect(leaders).toEqual(new Set(["a", "b"])); // healthy again → back in rotation
  });

  it("orders cooling keys by soonest recovery when everything is cooling", () => {
    const c = clock();
    const pool = new FailoverPool(["a", "b"], { now: c.now, baseCooldownMs: 10_000 });
    pool.markFailure("a");
    pool.markFailure("a"); // a: 20s
    pool.markFailure("b"); // b: 10s
    expect(pool.orderedKeys()).toEqual(["b", "a"]);
  });

  it("ignores unknown keys and de-duplicates the constructor input", () => {
    const pool = new FailoverPool(["a", "a", "b"]);
    expect(pool.size).toBe(2);
    expect(() => pool.markFailure("zzz")).not.toThrow();
    expect(() => pool.markSuccess("zzz")).not.toThrow();
  });

  it("handles an empty pool", () => {
    expect(new FailoverPool([]).orderedKeys()).toEqual([]);
  });
});

describe("withKeyFailover", () => {
  it("returns the first success without touching later keys", async () => {
    const pool = new FailoverPool(["a", "b"]);
    const attempt = vi.fn(async (key: string) => `ok:${key}`);
    await expect(withKeyFailover(pool, "test", retryable, attempt)).resolves.toBe("ok:a");
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("falls through retryable failures within the same call", async () => {
    const pool = new FailoverPool(["a", "b", "c"]);
    const attempt = vi.fn(async (key: string) => {
      if (key !== "c") throw new Error("quota");
      return "ok:c";
    });
    await expect(withKeyFailover(pool, "test", retryable, attempt)).resolves.toBe("ok:c");
    expect(attempt.mock.calls.map((call) => call[0])).toEqual(["a", "b", "c"]);
  });

  it("throws non-retryable errors immediately without trying other keys", async () => {
    const pool = new FailoverPool(["a", "b"]);
    const attempt = vi.fn(async () => {
      throw new Error("boom");
    });
    await expect(withKeyFailover(pool, "test", retryable, attempt)).rejects.toThrow("boom");
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("throws AllKeysExhaustedError (with the last error, no key material) when all fail", async () => {
    const pool = new FailoverPool(["secret-key-1", "secret-key-2"]);
    const error = await withKeyFailover(pool, "AI", retryable, async () => {
      throw new Error("quota");
    }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AllKeysExhaustedError);
    const exhausted = error as AllKeysExhaustedError;
    expect(exhausted.attempts).toBe(2);
    expect((exhausted.lastError as Error).message).toBe("quota");
    expect(exhausted.message).not.toContain("secret-key");
  });

  it("puts a retryably-failed key on cooldown and leaves the successful one healthy", async () => {
    const c = clock();
    const pool = new FailoverPool(["a", "b"], { now: c.now, baseCooldownMs: 30_000 });
    await withKeyFailover(pool, "test", retryable, async (key) => {
      if (key === "a") throw new Error("quota");
      return "ok";
    });
    expect(pool.cooldownRemainingMs("a")).toBe(30_000);
    expect(pool.cooldownRemainingMs("b")).toBe(0);
  });

  it("leaves a key healthy after a non-retryable error", async () => {
    const pool = new FailoverPool(["a"]);
    await expect(
      withKeyFailover(pool, "test", retryable, async () => {
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");
    expect(pool.cooldownRemainingMs("a")).toBe(0);
  });

  it("throws a clear error when no keys are configured", async () => {
    await expect(
      withKeyFailover(new FailoverPool([]), "AI", retryable, async () => "x")
    ).rejects.toThrow("No AI keys are configured.");
  });
});
