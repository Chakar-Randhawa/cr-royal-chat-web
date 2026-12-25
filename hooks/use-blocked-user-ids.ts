"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Ids of everyone the signed-in user has blocked (RLS limits rows to the caller's own). */
export function useBlockedUserIds(selfUserId: string): ReadonlySet<string> {
  const [blockedIds, setBlockedIds] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    void supabase
      .from("blocked_users")
      .select("blocked_id")
      .eq("blocker_id", selfUserId)
      .then(({ data }) => {
        if (!cancelled && data) setBlockedIds(new Set(data.map((row) => row.blocked_id)));
      });

    return () => {
      cancelled = true;
    };
  }, [selfUserId]);

  return blockedIds;
}
