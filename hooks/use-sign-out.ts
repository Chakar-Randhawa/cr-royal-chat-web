"use client";

import { useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { beginLocalSignOut, endLocalSignOut } from "@/lib/local-sign-out";
import {
  clearOutbox,
  performSignOut,
  purgePrivateCaches,
  type SignOutDeps,
} from "@/lib/session-cleanup";

/**
 * Stops web-push for THIS browser: otherwise a signed-out device keeps
 * receiving the previous user's message notifications. Uses
 * getRegistration() rather than `serviceWorker.ready`, which never
 * resolves when no service worker is registered (e.g. local dev).
 */
async function unregisterPushForThisDevice(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;

  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;

  const endpoint = subscription.endpoint;
  try {
    // Remove the server-side row while the session is still valid.
    await fetch("/api/notifications/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint }),
    });
  } finally {
    // Even if the server call failed, stop this device receiving pushes.
    await subscription.unsubscribe();
  }
}

function buildBrowserDeps(): SignOutDeps {
  const supabase = createClient();
  return {
    markOffline: async () => {
      await supabase.rpc("update_presence_status", { p_status: "offline" });
    },
    unregisterPush: unregisterPushForThisDevice,
    signOut: () => supabase.auth.signOut(),
    clearLocalState: async () => {
      clearOutbox(window.localStorage);
      if ("caches" in window) {
        await purgePrivateCaches<Request>(window.caches, window.location.origin);
      }
    },
  };
}

interface UseSignOutResult {
  signOut: () => Promise<void>;
  isSigningOut: boolean;
  /** Set when sign-out could not be completed; the user is still signed in. */
  error: string | null;
}

export function useSignOut(): UseSignOutResult {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signOut = useCallback(async () => {
    setIsSigningOut(true);
    setError(null);

    beginLocalSignOut();
    const { ok } = await performSignOut(buildBrowserDeps());

    if (!ok) {
      endLocalSignOut();
      setIsSigningOut(false);
      setError("Couldn’t log out. Check your connection and try again.");
      return;
    }

    // A full navigation (not router.push) drops every in-memory
    // trace of the old session: Ably connection, E2EE keys, React
    // state and the router cache.
    window.location.assign("/login");
  }, []);

  return { signOut, isSigningOut, error };
}
