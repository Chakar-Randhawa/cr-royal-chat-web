"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  CHAT_PREFERENCES_KEY,
  DEFAULT_CHAT_PREFERENCES,
  parseChatPreferences,
  serializeChatPreferences,
  type ChatPreferences,
} from "@/lib/chat-preferences";

const listeners = new Set<() => void>();

// useSyncExternalStore needs the SAME object back while nothing changed,
// or it re-renders forever. Cache by the raw stored string.
let cachedRaw: string | null | undefined;
let cachedValue: ChatPreferences = DEFAULT_CHAT_PREFERENCES;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(CHAT_PREFERENCES_KEY);
  } catch {
    return null; // storage blocked (private mode): behave as if nothing is stored
  }
}

function getSnapshot(): ChatPreferences {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedValue = parseChatPreferences(raw);
  }
  return cachedValue;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Changes from another tab arrive as a `storage` event; same-tab changes are notified below.
  const onStorage = (event: StorageEvent) => {
    if (event.key === CHAT_PREFERENCES_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Current chat preferences plus a setter that merges a partial update. */
export function useChatPreferences(): [ChatPreferences, (patch: Partial<ChatPreferences>) => void] {
  const preferences = useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_CHAT_PREFERENCES);

  const update = useCallback((patch: Partial<ChatPreferences>) => {
    const next = { ...getSnapshot(), ...patch };
    try {
      window.localStorage.setItem(CHAT_PREFERENCES_KEY, serializeChatPreferences(next));
    } catch {
      // Storage unavailable: the preference simply won't persist.
    }
    listeners.forEach((listener) => listener());
  }, []);

  return [preferences, update];
}
