"use client";

import * as React from "react";
import { BaseRealtime, WebSocketTransport, FetchRequest, RealtimePresence } from "ably/modular";
import type { RealtimeClient, ErrorInfo } from "ably";
import { createClient } from "@/lib/supabase/client";
import { PRESENCE_CHANNEL, type PresenceData, type PresenceStatus } from "@/lib/chat-types";
import { isAblyQuotaError } from "@/lib/ably/key-selection";

interface AblyContextValue {
  client: RealtimeClient | null;
  selfStatus: PresenceStatus;
  /** Forces a fresh token fetch — call after creating a new room so
   * the typing-channel capability (computed server-side from current
   * room membership) picks up the room immediately instead of
   * waiting for the token's natural 1-hour renewal. */
  refreshAuth: () => Promise<void>;
}

const AblyContext = React.createContext<AblyContextValue>({
  client: null,
  selfStatus: "offline",
  refreshAuth: async () => {},
});

const AWAY_AFTER_MS = 60_000; // idle this long (tab hidden) → "away"

// Multi-key failover (see lib/ably/key-selection.ts): a key that hit a
// quota error is avoided for this long, and at most this many automatic
// re-authorisations are attempted per outage so a pool where every key
// is exhausted can never turn into a request loop.
const FAILED_KEY_COOLDOWN_MS = 10 * 60_000;
const MAX_FAILOVER_ATTEMPTS = 3;

function persistPresence(status: PresenceStatus) {
  const supabase = createClient();
  // Fire-and-forget: the DB copy is a fallback for offline "last
  // seen" display, not the live signal — Ably presence is the source
  // of truth while connected.
  void supabase.rpc("update_presence_status", { p_status: status });
}

export function AblyProvider({
  userId,
  showPresence = true,
  children,
}: {
  userId: string;
  /** False when the user chose to hide when they are online (Settings → Privacy). */
  showPresence?: boolean;
  children: React.ReactNode;
}) {
  const [client, setClient] = React.useState<RealtimeClient | null>(null);
  const [selfStatus, setSelfStatus] = React.useState<PresenceStatus>("offline");
  const awayTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  // Read by the long-lived connection handlers below, which must not be
  // re-created (and the socket reconnected) every time the setting flips.
  const showPresenceRef = React.useRef(showPresence);
  showPresenceRef.current = showPresence;

  React.useEffect(() => {
    // Key names (never secrets) that failed with a quota error, and the
    // key the current token was minted from.
    const failedKeys = new Map<string, number>();
    let activeKeyName: string | null = null;
    let failoverAttempts = 0;

    function currentExclusions(): string[] {
      const now = Date.now();
      const names: string[] = [];
      for (const [name, failedAt] of failedKeys) {
        if (now - failedAt < FAILED_KEY_COOLDOWN_MS) names.push(name);
        else failedKeys.delete(name);
      }
      return names;
    }

    const realtime: RealtimeClient = new BaseRealtime({
      authCallback: async (_params, callback) => {
        try {
          const res = await fetch("/api/realtime/ably-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ excludeKeyNames: currentExclusions() }),
          });
          if (!res.ok) throw new Error("Failed to fetch Ably token");
          const tokenRequest = await res.json();
          activeKeyName =
            typeof tokenRequest?.keyName === "string" ? tokenRequest.keyName : null;
          callback(null, tokenRequest);
        } catch (err) {
          callback(err as ErrorInfo, null);
        }
      },
      clientId: userId,
      plugins: { WebSocketTransport, FetchRequest, RealtimePresence },
    });

    setClient(realtime);

    const presenceChannel = realtime.channels.get(PRESENCE_CHANNEL);

    async function enterOnline() {
      // A user who hides their presence stays connected (messages, typing and
      // calls still work) but never announces that they are online.
      if (!showPresenceRef.current) return;
      const data: PresenceData = { status: "online", lastSeenAt: new Date().toISOString() };
      await presenceChannel.presence.enter(data);
      setSelfStatus("online");
      persistPresence("online");
    }

    realtime.connection.on("connected", () => {
      void enterOnline();
    });

    // Quota failover: if the connection dies because the key we are
    // using is over its limits, remember that key and fetch a fresh
    // token — the server will hand out a token from the next key.
    realtime.connection.on((change) => {
      if (change.current === "connected") {
        failoverAttempts = 0;
        return;
      }
      if (
        change.current !== "failed" &&
        change.current !== "disconnected" &&
        change.current !== "suspended"
      ) {
        return;
      }
      if (!activeKeyName || !isAblyQuotaError(change.reason)) return;

      failedKeys.set(activeKeyName, Date.now());
      if (failoverAttempts >= MAX_FAILOVER_ATTEMPTS) return;
      failoverAttempts += 1;
      void realtime.auth.authorize().catch(() => undefined);
    });

    function clearAwayTimer() {
      if (awayTimerRef.current) {
        clearTimeout(awayTimerRef.current);
        awayTimerRef.current = null;
      }
    }

    function handleVisibilityChange() {
      if (!showPresenceRef.current) return;
      if (document.visibilityState === "hidden") {
        clearAwayTimer();
        awayTimerRef.current = setTimeout(async () => {
          if (!showPresenceRef.current) return;
          const data: PresenceData = {
            status: "away",
            lastSeenAt: new Date().toISOString(),
          };
          await presenceChannel.presence.update(data);
          setSelfStatus("away");
          persistPresence("away");
        }, AWAY_AFTER_MS);
      } else {
        clearAwayTimer();
        void enterOnline();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    function handlePageHide() {
      persistPresence("offline");
      // navigator.sendBeacon can't carry our auth cookies to a JSON
      // POST reliably across browsers, and the fetch here is racing
      // page teardown — Ably's own presence timeout (~15s after the
      // socket drops) is the real backstop for marking this device
      // offline to other connected clients.
      void presenceChannel.presence.leave().catch(() => undefined);
    }

    window.addEventListener("pagehide", handlePageHide);

    return () => {
      clearAwayTimer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      void presenceChannel.presence.leave().catch(() => undefined);
      realtime.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Flipping the setting while connected takes effect straight away, without
  // reconnecting: hiding leaves the presence channel, showing re-enters it.
  React.useEffect(() => {
    if (!client) return;
    const channel = client.channels.get(PRESENCE_CHANNEL);

    if (!showPresence) {
      void channel.presence.leave().catch(() => undefined);
      setSelfStatus("offline");
      return;
    }

    // Not connected yet: the "connected" handler above enters presence itself.
    if (client.connection.state === "connected") {
      const data: PresenceData = { status: "online", lastSeenAt: new Date().toISOString() };
      void channel.presence
        .enter(data)
        .then(() => {
          setSelfStatus("online");
          persistPresence("online");
        })
        .catch(() => undefined);
    }
  }, [showPresence, client]);

  const value = React.useMemo(
    () => ({
      client,
      selfStatus,
      refreshAuth: async () => {
        if (client) await client.auth.authorize();
      },
    }),
    [client, selfStatus]
  );

  return <AblyContext.Provider value={value}>{children}</AblyContext.Provider>;
}

export function useAblyClient(): AblyContextValue {
  return React.useContext(AblyContext);
}
