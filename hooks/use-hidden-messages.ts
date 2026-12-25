"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Ids this user has deleted for themselves, among the loaded messages. */
export function useHiddenMessages(messageIds: string[]) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const key = messageIds.filter((id) => !id.startsWith("optimistic-")).join(",");

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const ids = key.split(",");
    void (async () => {
      // Chunked so a long history does not overflow the request URL.
      for (let i = 0; i < ids.length; i += 100) {
        const { data } = await createClient()
          .from("hidden_messages")
          .select("message_id")
          .in("message_id", ids.slice(i, i + 100));
        if (cancelled) return;
        if (data?.length) setHidden((prev) => new Set([...prev, ...data.map((r) => r.message_id)]));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key]);

  const hide = useCallback(async (id: string) => {
    const { error } = await createClient().from("hidden_messages").insert({ message_id: id });
    // 23505: already hidden from another tab.
    if (!error || error.code === "23505") setHidden((prev) => new Set(prev).add(id));
    return !error || error.code === "23505";
  }, []);

  return { hidden, hide };
}
