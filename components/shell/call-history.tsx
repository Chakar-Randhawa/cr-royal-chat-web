"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { formatRelativeTime } from "@/lib/format-time";

interface Entry {
  id: string;
  roomId: string;
  label: string;
  startedAt: string;
}

export function CallHistory({ selfUserId }: { selfUserId: string }) {
  const [entries, setEntries] = useState<Entry[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const supabase = createClient();
      const [{ data: calls }, { data: rooms }] = await Promise.all([
        supabase.from("call_history").select("*").order("started_at", { ascending: false }).limit(30),
        supabase.rpc("get_my_room_list"),
      ]);
      const names = new Map((rooms ?? []).map((r) => [r.room_id, r.other_username]));
      if (cancelled) return;
      setEntries(
        (calls ?? []).map((c) => {
          const outgoing = c.caller_id === selfUserId;
          const kind = c.answered_at ? (outgoing ? "Outgoing" : "Incoming") : outgoing ? "Not answered" : "Missed";
          return {
            id: c.id,
            roomId: c.room_id,
            label: `@${names.get(c.room_id) ?? "unknown"} · ${kind} ${c.media_type} call`,
            startedAt: c.started_at,
          };
        })
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [selfUserId]);

  if (entries.length === 0) return null;

  return (
    <section aria-label="Recent calls" className="max-h-60 shrink-0 overflow-y-auto border-b border-border px-3 pb-2">
      <h2 className="px-3 py-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Recent</h2>
      <ul>
        {entries.map((e) => (
          <li key={e.id}>
            <Link href={`/dashboard/chat/${e.roomId}`} className="block rounded-lg px-3 py-2 text-sm hover:bg-secondary">
              <span className="block truncate">{e.label}</span>
              <span className="text-xs text-muted-foreground">{formatRelativeTime(e.startedAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
