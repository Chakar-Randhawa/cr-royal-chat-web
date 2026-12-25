import { parseKeyPool } from "@/lib/key-pool";

/**
 * Pure (I/O-free, env-free, client-safe) helpers for choosing between
 * several Ably API keys. Nothing here ever returns or logs a secret
 * except `AblyKeyEntry.key`, which only the server-only module uses.
 *
 * IMPORTANT — what multiple Ably keys can and cannot do:
 * `createTokenRequest` is a LOCAL signing operation; it never contacts
 * Ably, so a quota problem can never surface on the server while
 * minting. Quota / limit errors only appear on the CLIENT when it
 * connects. Failover is therefore client-driven: the browser reports
 * which key names have failed (`excludeKeyNames`) and the server hands
 * out a token from the next key.
 * Ably channels are scoped per APP, so all keys in the pool must belong
 * to the SAME app (e.g. rotation / replacement keys). Keys from
 * different apps would put users in separate channel namespaces and
 * break presence, typing and calls between them.
 */
export interface AblyKeyEntry {
  /** Full "appId.keyId:secret" string. Server-side only. */
  key: string;
  /** Public identifier "appId.keyId" — also present in every TokenRequest. */
  name: string;
}

/** "appId.keyId:secret" → "appId.keyId", or null if malformed. */
export function keyNameOf(key: string): string | null {
  const idx = key.indexOf(":");
  if (idx <= 0 || idx === key.length - 1) return null;
  return key.slice(0, idx);
}

/** Parses ABLY_API_KEYS (fallback ABLY_API_KEY), dropping malformed entries. */
export function parseAblyKeys(
  poolEnv: string | undefined,
  legacyEnv?: string | undefined
): AblyKeyEntry[] {
  const entries: AblyKeyEntry[] = [];
  const seenNames = new Set<string>();
  for (const key of parseKeyPool(poolEnv, legacyEnv)) {
    const name = keyNameOf(key);
    if (!name || seenNames.has(name)) continue;
    seenNames.add(name);
    entries.push({ key, name });
  }
  return entries;
}

/** Validates the client-supplied list of failed key names (untrusted input). */
export function sanitizeExcludedNames(input: unknown, max = 16): string[] {
  if (!Array.isArray(input)) return [];
  const names: string[] = [];
  for (const item of input) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (trimmed.length === 0 || trimmed.length > 128) continue;
    if (!names.includes(trimmed)) names.push(trimmed);
    if (names.length >= max) break;
  }
  return names;
}

/**
 * First key (in configured order) whose name is not excluded. If the
 * client has excluded every key, returns the first key anyway with
 * `allExcluded: true` — quota may have recovered, and handing out a
 * token is harmless; the client caps its own retries.
 */
export function pickAblyKey(
  entries: readonly AblyKeyEntry[],
  excludedNames: readonly string[]
): { entry: AblyKeyEntry; allExcluded: boolean } | null {
  const first = entries[0];
  if (!first) return null;
  const available = entries.find((entry) => !excludedNames.includes(entry.name));
  if (available) return { entry: available, allExcluded: false };
  return { entry: first, allExcluded: true };
}

/**
 * True for Ably quota / rate-limit style connection errors: HTTP 429
 * or an Ably 429xx error code. Deliberately narrow — auth errors are
 * NOT included because a 401 also happens for ordinary token expiry,
 * which the SDK renews by itself.
 */
export function isAblyQuotaError(
  reason: { code?: number; statusCode?: number } | null | undefined
): boolean {
  if (!reason) return false;
  if (reason.statusCode === 429) return true;
  const code = reason.code;
  return typeof code === "number" && code >= 42900 && code <= 42999;
}
