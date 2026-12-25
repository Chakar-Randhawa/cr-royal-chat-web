"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { joinBlockedUsers, type BlockedProfile, type BlockedRow, type BlockedUser } from "@/lib/blocked-users";

type Status = "loading" | "ready" | "error";

/** The people the signed-in user has blocked, with an optimistic, reversible unblock. */
export function useBlockedUsers(selfUserId: string) {
  const [users, setUsers] = useState<BlockedUser[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    setStatus("loading");

    async function load() {
      const { data: rows, error } = await supabase
        .from("blocked_users")
        .select("blocked_id, created_at")
        .eq("blocker_id", selfUserId);

      if (cancelled) return;
      if (error || !rows) {
        setStatus("error");
        return;
      }
      if (rows.length === 0) {
        setUsers([]);
        setStatus("ready");
        return;
      }

      const { data: profiles, error: profileError } = await supabase
        .from("profiles")
        .select("id, username, avatar_color")
        .in("id", rows.map((row) => row.blocked_id));

      if (cancelled) return;
      if (profileError) {
        setStatus("error");
        return;
      }
      setUsers(joinBlockedUsers(rows as BlockedRow[], (profiles ?? []) as BlockedProfile[]));
      setStatus("ready");
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [selfUserId, retryToken]);

  /** Returns false (and restores the row) if the server refused. */
  const unblock = useCallback(
    async (blockedId: string): Promise<boolean> => {
      let removed: BlockedUser | undefined;
      setUsers((previous) => {
        removed = previous.find((user) => user.id === blockedId);
        return previous.filter((user) => user.id !== blockedId);
      });

      const { error } = await createClient()
        .from("blocked_users")
        .delete()
        .eq("blocker_id", selfUserId)
        .eq("blocked_id", blockedId);

      if (error) {
        const restore = removed;
        if (restore) setUsers((previous) => joinBlockedUsers(
          [...previous, restore].map((u) => ({ blocked_id: u.id, created_at: u.blockedAt })),
          [...previous, restore].map((u) => ({ id: u.id, username: u.username, avatar_color: u.avatarColor }))
        ));
        return false;
      }
      return true;
    },
    [selfUserId]
  );

  return { users, status, unblock, retry: () => setRetryToken((token) => token + 1) };
}
