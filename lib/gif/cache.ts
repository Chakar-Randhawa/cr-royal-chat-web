/**
 * Tiny in-memory TTL cache with a size cap, used to keep repeat GIF
 * searches (and the trending list everyone opens first) off the
 * provider. The free GIPHY key allows only a few dozen requests an
 * hour in total, so every avoided call matters.
 *
 * Per server instance and best-effort: on a serverless host each warm
 * instance has its own copy, which still absorbs bursts.
 */
export class TtlCache<V> {
  private readonly entries = new Map<string, { value: V; expiresAt: number }>();

  constructor(
    private readonly maxEntries: number,
    private readonly now: () => number = Date.now
  ) {}

  get(key: string): V | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: V, ttlMs: number): void {
    // Re-inserting moves the key to the end, which keeps eviction oldest-first.
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt: this.now() + ttlMs });

    if (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
  }

  get size(): number {
    return this.entries.size;
  }
}
