/**
 * Parses a credential pool from environment variables.
 *
 * `poolEnv` (e.g. ABLY_API_KEYS / AI_API_KEYS) holds one or more keys
 * separated by newlines and/or commas. `legacyEnv` (the original
 * single-key variable, e.g. ABLY_API_KEY) is used only when the pool
 * variable yields nothing — so existing deployments keep working with
 * no change, and the pool variable always wins when both are set.
 *
 * Entries are trimmed, empties are dropped and duplicates are removed
 * (first occurrence wins, so the order you write the keys in is the
 * order they are preferred in).
 */
export function parseKeyPool(
  poolEnv: string | undefined,
  legacyEnv?: string | undefined
): string[] {
  const fromPool = splitKeys(poolEnv);
  if (fromPool.length > 0) return fromPool;
  return splitKeys(legacyEnv);
}

function splitKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const part of raw.split(/[\n,]/)) {
    const key = part.trim();
    if (key.length === 0 || seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  return keys;
}
