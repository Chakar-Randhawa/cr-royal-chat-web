import { describe, expect, it, vi } from "vitest";
import {
  clearOutbox,
  isPrivateCacheEntry,
  performSignOut,
  purgePrivateCaches,
  withTimeout,
  type CacheStorageLike,
  type SignOutDeps,
} from "@/lib/session-cleanup";
import { OUTBOX_STORAGE_KEY } from "@/lib/storage-keys";

const ORIGIN = "https://chat.example.com";

describe("isPrivateCacheEntry", () => {
  it.each([
    ["/dashboard/chat", true],
    ["/dashboard/chat/abc", true],
    ["/api/profile/anything", true],
    ["/", true],
    ["/some/unknown.json", true],
    ["/offline.html", false],
    ["/manifest.webmanifest", false],
    ["/icons/icon-192.png", false],
    ["/stickers/lol.svg", false],
    ["/_next/static/chunks/main.js", false],
  ])("%s → private: %s", (path, expected) => {
    expect(isPrivateCacheEntry(`${ORIGIN}${path}`, ORIGIN)).toBe(expected);
  });

  it("treats other origins and garbage as private", () => {
    expect(isPrivateCacheEntry("https://evil.example/icons/x.png", ORIGIN)).toBe(true);
    expect(isPrivateCacheEntry("http://[", ORIGIN)).toBe(true);
  });

  it("ignores query strings when matching public paths", () => {
    expect(isPrivateCacheEntry(`${ORIGIN}/offline.html?x=1`, ORIGIN)).toBe(false);
  });

  it("does not let a look-alike path slip through as public", () => {
    expect(isPrivateCacheEntry(`${ORIGIN}/offline.html.private`, ORIGIN)).toBe(true);
    expect(isPrivateCacheEntry(`${ORIGIN}/iconsX/a.png`, ORIGIN)).toBe(true);
  });
});

function fakeCacheStorage(contents: Record<string, string[]>) {
  const store = new Map(Object.entries(contents).map(([name, urls]) => [name, new Set(urls)]));
  const storage: CacheStorageLike<{ url: string }> = {
    keys: async () => Array.from(store.keys()),
    open: async (name) => {
      const entries = store.get(name) ?? new Set<string>();
      return {
        keys: async () => Array.from(entries).map((url) => ({ url })),
        delete: async ({ url }) => entries.delete(url),
      };
    },
  };
  return { storage, store };
}

describe("purgePrivateCaches", () => {
  it("removes private entries, keeps public ones, and reports the count", async () => {
    const { storage, store } = fakeCacheStorage({
      "cr-royal-v1": [
        `${ORIGIN}/dashboard/chat`,
        `${ORIGIN}/api/x`,
        `${ORIGIN}/offline.html`,
        `${ORIGIN}/_next/static/a.js`,
      ],
    });
    const removed = await purgePrivateCaches(storage, ORIGIN);
    expect(removed).toBe(2);
    expect(Array.from(store.get("cr-royal-v1")!)).toEqual([
      `${ORIGIN}/offline.html`,
      `${ORIGIN}/_next/static/a.js`,
    ]);
  });

  it("never touches caches that do not belong to the service worker", async () => {
    const { storage, store } = fakeCacheStorage({
      "someone-elses-cache": [`${ORIGIN}/dashboard/chat`],
    });
    expect(await purgePrivateCaches(storage, ORIGIN)).toBe(0);
    expect(store.get("someone-elses-cache")?.size).toBe(1);
  });

  it("copes with no caches at all", async () => {
    const { storage } = fakeCacheStorage({});
    expect(await purgePrivateCaches(storage, ORIGIN)).toBe(0);
  });
});

describe("clearOutbox", () => {
  it("removes exactly the outbox key", () => {
    const removeItem = vi.fn();
    clearOutbox({ removeItem });
    expect(removeItem).toHaveBeenCalledExactlyOnceWith(OUTBOX_STORAGE_KEY);
  });
});

describe("withTimeout", () => {
  it("resolves with the value when work finishes in time", async () => {
    await expect(withTimeout(Promise.resolve(7), 50)).resolves.toBe(7);
  });
  it("rejects when work is too slow", async () => {
    await expect(withTimeout(new Promise<void>(() => undefined), 10)).rejects.toThrow("timeout");
  });
  it("propagates the work's own rejection", async () => {
    await expect(withTimeout(Promise.reject(new Error("nope")), 50)).rejects.toThrow("nope");
  });
});

function makeDeps(overrides: Partial<SignOutDeps> = {}) {
  const calls: string[] = [];
  const deps: SignOutDeps = {
    markOffline: vi.fn(async () => void calls.push("markOffline")),
    unregisterPush: vi.fn(async () => void calls.push("unregisterPush")),
    signOut: vi.fn(async () => {
      calls.push("signOut");
      return { error: null };
    }),
    clearLocalState: vi.fn(async () => void calls.push("clearLocalState")),
    ...overrides,
  };
  return { deps, calls };
}

describe("performSignOut", () => {
  it("does session-dependent steps first, then signs out, then wipes local state", async () => {
    const { deps, calls } = makeDeps();
    await expect(performSignOut(deps)).resolves.toEqual({ ok: true });
    expect(calls.indexOf("signOut")).toBeGreaterThan(calls.indexOf("markOffline"));
    expect(calls.indexOf("signOut")).toBeGreaterThan(calls.indexOf("unregisterPush"));
    expect(calls.at(-1)).toBe("clearLocalState");
  });

  it("still signs out when presence or push cleanup throws", async () => {
    const { deps } = makeDeps({
      markOffline: vi.fn(async () => {
        throw new Error("rpc down");
      }),
      unregisterPush: vi.fn(async () => {
        throw new Error("push down");
      }),
    });
    await expect(performSignOut(deps)).resolves.toEqual({ ok: true });
    expect(deps.signOut).toHaveBeenCalledTimes(1);
    expect(deps.clearLocalState).toHaveBeenCalledTimes(1);
  });

  it("keeps local state and reports failure when sign-out returns an error", async () => {
    const { deps } = makeDeps({ signOut: vi.fn(async () => ({ error: new Error("offline") })) });
    await expect(performSignOut(deps)).resolves.toEqual({ ok: false });
    expect(deps.clearLocalState).not.toHaveBeenCalled();
  });

  it("keeps local state and reports failure when sign-out throws", async () => {
    const { deps } = makeDeps({
      signOut: vi.fn(async () => {
        throw new Error("network");
      }),
    });
    await expect(performSignOut(deps)).resolves.toEqual({ ok: false });
    expect(deps.clearLocalState).not.toHaveBeenCalled();
  });

  it("still succeeds if local cleanup fails after a confirmed sign-out", async () => {
    const { deps } = makeDeps({
      clearLocalState: vi.fn(async () => {
        throw new Error("storage blocked");
      }),
    });
    await expect(performSignOut(deps)).resolves.toEqual({ ok: true });
  });
});
