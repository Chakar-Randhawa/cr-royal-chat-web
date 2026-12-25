import "server-only";
import Ably from "ably";
import { parseAblyKeys, type AblyKeyEntry } from "@/lib/ably/key-selection";

const restClients = new Map<string, Ably.Rest>();

/**
 * All configured Ably keys, in preference order. Reads ABLY_API_KEYS
 * (newline / comma separated) and falls back to the original single
 * ABLY_API_KEY, so existing deployments keep working unchanged.
 */
export function getAblyKeyEntries(): AblyKeyEntry[] {
  return parseAblyKeys(process.env.ABLY_API_KEYS, process.env.ABLY_API_KEY);
}

/**
 * REST client for one specific key, cached per key name. The full API
 * key lives only here, server-side — the browser only ever receives
 * short-lived, capability-scoped TokenRequests from
 * /api/realtime/ably-token.
 */
export function getAblyRestClientFor(entry: AblyKeyEntry): Ably.Rest {
  const cached = restClients.get(entry.name);
  if (cached) return cached;
  const client = new Ably.Rest({ key: entry.key });
  restClients.set(entry.name, client);
  return client;
}
