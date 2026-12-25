/**
 * Generic multi-credential failover.
 *
 * A FailoverPool tracks which keys are currently usable. A key that
 * fails with a quota / rate-limit style error is put on cooldown
 * (exponential: 30s → 1m → 2m … capped at 30 min) and moved to the back
 * of the try-order rather than dropped, so if every key is cooling the
 * pool still tries the one that recovers soonest instead of giving up.
 *
 * This module is deliberately free of I/O and of any `server-only`
 * import so it can be unit-tested directly.
 */

export interface FailoverPoolOptions {
  baseCooldownMs?: number;
  maxCooldownMs?: number;
  /** Injectable clock for tests. */
  now?: () => number;
}

interface KeyState {
  consecutiveFailures: number;
  disabledUntil: number;
}

const DEFAULT_BASE_COOLDOWN_MS = 30_000;
const DEFAULT_MAX_COOLDOWN_MS = 30 * 60_000;

export class FailoverPool {
  private readonly keys: string[];
  private readonly state = new Map<string, KeyState>();
  private readonly baseCooldownMs: number;
  private readonly maxCooldownMs: number;
  private readonly now: () => number;
  private cursor = 0;

  constructor(keys: readonly string[], options: FailoverPoolOptions = {}) {
    this.keys = Array.from(new Set(keys));
    this.baseCooldownMs = options.baseCooldownMs ?? DEFAULT_BASE_COOLDOWN_MS;
    this.maxCooldownMs = options.maxCooldownMs ?? DEFAULT_MAX_COOLDOWN_MS;
    this.now = options.now ?? Date.now;
    for (const key of this.keys) {
      this.state.set(key, { consecutiveFailures: 0, disabledUntil: 0 });
    }
  }

  get size(): number {
    return this.keys.length;
  }

  /**
   * Keys in the order they should be attempted for ONE request:
   * healthy keys first (rotated by a round-robin cursor so load is
   * spread), then cooling keys, soonest-to-recover first. Every key
   * appears exactly once.
   */
  orderedKeys(): string[] {
    if (this.keys.length === 0) return [];

    const now = this.now();
    const start = this.cursor % this.keys.length;
    this.cursor = (this.cursor + 1) % this.keys.length;

    const rotated = [...this.keys.slice(start), ...this.keys.slice(0, start)];
    const healthy: string[] = [];
    const cooling: { key: string; until: number }[] = [];

    for (const key of rotated) {
      const until = this.state.get(key)?.disabledUntil ?? 0;
      if (until <= now) healthy.push(key);
      else cooling.push({ key, until });
    }

    cooling.sort((a, b) => a.until - b.until);
    return [...healthy, ...cooling.map((entry) => entry.key)];
  }

  /** Milliseconds until `key` is considered healthy again (0 if it already is). */
  cooldownRemainingMs(key: string): number {
    const until = this.state.get(key)?.disabledUntil ?? 0;
    return Math.max(0, until - this.now());
  }

  markFailure(key: string): void {
    const entry = this.state.get(key);
    if (!entry) return;
    entry.consecutiveFailures += 1;
    const cooldown = Math.min(
      this.baseCooldownMs * 2 ** (entry.consecutiveFailures - 1),
      this.maxCooldownMs
    );
    entry.disabledUntil = this.now() + cooldown;
  }

  markSuccess(key: string): void {
    const entry = this.state.get(key);
    if (!entry) return;
    entry.consecutiveFailures = 0;
    entry.disabledUntil = 0;
  }
}

/**
 * Thrown when every key in the pool was tried and every one failed
 * with a retryable (quota-style) error. Never contains key material.
 */
export class AllKeysExhaustedError extends Error {
  readonly attempts: number;
  readonly lastError: unknown;

  constructor(poolName: string, attempts: number, lastError: unknown) {
    super(`All ${attempts} ${poolName} key(s) failed with retryable errors.`);
    this.name = "AllKeysExhaustedError";
    this.attempts = attempts;
    this.lastError = lastError;
  }
}

/**
 * Runs `attempt` with each key in turn until one succeeds.
 *
 *  - A retryable error (per `isRetryable`) puts that key on cooldown
 *    and moves on to the next key within the SAME request.
 *  - A non-retryable error is thrown immediately: it says nothing
 *    about the key's health (bad input, provider outage, timeout), so
 *    burning through every other key would only multiply the damage.
 *  - If every key fails retryably, throws AllKeysExhaustedError.
 */
export async function withKeyFailover<T>(
  pool: FailoverPool,
  poolName: string,
  isRetryable: (error: unknown) => boolean,
  attempt: (key: string) => Promise<T>
): Promise<T> {
  const keys = pool.orderedKeys();
  if (keys.length === 0) {
    throw new Error(`No ${poolName} keys are configured.`);
  }

  let lastError: unknown;
  for (const key of keys) {
    try {
      const result = await attempt(key);
      pool.markSuccess(key);
      return result;
    } catch (error) {
      if (!isRetryable(error)) throw error;
      pool.markFailure(key);
      lastError = error;
    }
  }

  throw new AllKeysExhaustedError(poolName, keys.length, lastError);
}
