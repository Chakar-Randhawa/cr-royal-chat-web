import { OUTBOX_STORAGE_KEY, SW_CACHE_PREFIX } from "@/lib/storage-keys";

/**
 * Everything that must happen when someone logs out so the next person
 * using the same browser inherits nothing from them. Kept free of
 * browser globals (all collaborators are injected) so each step and the
 * orchestration order can be unit-tested.
 */

/** A step that only improves hygiene must never block or hang the logout. */
const BEST_EFFORT_TIMEOUT_MS = 4_000;

/** The sign-out call itself may take longer, but must not spin forever on a dead connection. */
const SIGN_OUT_TIMEOUT_MS = 10_000;

/** Static, user-independent files the service worker may keep after logout. */
const PUBLIC_CACHE_PATHS = new Set(["/offline.html", "/manifest.webmanifest"]);
const PUBLIC_CACHE_PREFIXES = ["/_next/static/", "/icons/", "/stickers/"];

/**
 * The service worker caches navigations and GET /api/* responses. A
 * server-rendered page contains the user's contacts and message
 * previews, so after logout everything except known-public static
 * files is private and must be dropped.
 */
export function isPrivateCacheEntry(requestUrl: string, origin: string): boolean {
  let url: URL;
  try {
    url = new URL(requestUrl, origin);
  } catch {
    return true; // unparseable → treat as private, i.e. delete it
  }
  if (url.origin !== origin) return true;
  if (PUBLIC_CACHE_PATHS.has(url.pathname)) return false;
  return !PUBLIC_CACHE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

export interface CacheLike<R extends { url: string }> {
  keys(): Promise<ReadonlyArray<R>>;
  delete(request: R): Promise<boolean>;
}

export interface CacheStorageLike<R extends { url: string }> {
  keys(): Promise<string[]>;
  open(cacheName: string): Promise<CacheLike<R>>;
}

/** Deletes private entries from the service worker's caches; returns how many were removed. */
export async function purgePrivateCaches<R extends { url: string }>(
  cacheStorage: CacheStorageLike<R>,
  origin: string
): Promise<number> {
  let removed = 0;
  const names = (await cacheStorage.keys()).filter((name) => name.startsWith(SW_CACHE_PREFIX));
  for (const name of names) {
    const cache = await cacheStorage.open(name);
    for (const request of await cache.keys()) {
      if (isPrivateCacheEntry(request.url, origin) && (await cache.delete(request))) {
        removed += 1;
      }
    }
  }
  return removed;
}

/** Drops queued-but-unsent messages so they can never be sent as a different user. */
export function clearOutbox(storage: Pick<Storage, "removeItem">): void {
  storage.removeItem(OUTBOX_STORAGE_KEY);
}

/** Rejects after `ms`; the underlying work is left to finish or fail on its own. */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export interface SignOutDeps {
  /** Needs the session — runs BEFORE sign-out. */
  markOffline: () => Promise<void>;
  /** Needs the session — runs BEFORE sign-out. */
  unregisterPush: () => Promise<void>;
  /** Resolves with the auth error, or null on success. */
  signOut: () => Promise<{ error: unknown | null }>;
  /** Local-only cleanup — runs AFTER a successful sign-out. */
  clearLocalState: () => Promise<void>;
}

export interface SignOutResult {
  ok: boolean;
}

async function bestEffort(step: () => Promise<void>): Promise<void> {
  try {
    await withTimeout(step(), BEST_EFFORT_TIMEOUT_MS);
  } catch {
    // Deliberately ignored: see BEST_EFFORT_TIMEOUT_MS.
  }
}

/**
 * Order matters:
 *  1. session-dependent hygiene (presence → offline, stop push for this
 *     device) while we can still authenticate;
 *  2. the actual sign-out — if it fails (e.g. offline) we stop here and
 *     keep the local state, so the user is still signed in AND still
 *     has their unsent messages;
 *  3. only after a confirmed sign-out, wipe local per-user state.
 */
export async function performSignOut(deps: SignOutDeps): Promise<SignOutResult> {
  await Promise.all([bestEffort(deps.markOffline), bestEffort(deps.unregisterPush)]);

  let error: unknown | null;
  try {
    ({ error } = await withTimeout(deps.signOut(), SIGN_OUT_TIMEOUT_MS));
  } catch (thrown) {
    error = thrown;
  }
  if (error) return { ok: false };

  await bestEffort(deps.clearLocalState);
  return { ok: true };
}
