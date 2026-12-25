"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { rowToChatMessage } from "@/lib/message-mapper";
import { missingQuoteIds } from "@/lib/quote";
import type { ChatMessage } from "@/lib/chat-types";

/**
 * Resolves the message a reply quotes.
 *
 * Quoted messages that are already on screen come straight from
 * `messages` (so they stay live: an edit or a deletion shows up in the
 * quote immediately). Ones from further back, outside the loaded page,
 * are fetched once, in a single batched query. Returns
 *   ChatMessage → resolved · null → gone (expired / not visible) · undefined → still loading
 */
export function useQuotedMessages(roomId: string, messages: ChatMessage[]) {
  const [fetched, setFetched] = useState<ReadonlyMap<string, ChatMessage | null>>(new Map());
  const requested = useRef<Set<string>>(new Set());

  useEffect(() => {
    requested.current = new Set();
    setFetched(new Map());
  }, [roomId]);

  useEffect(() => {
    const missing = missingQuoteIds(messages, requested.current);
    if (missing.length === 0) return;

    for (const id of missing) requested.current.add(id);
    const supabase = createClient();

    void supabase
      .from("messages")
      .select("*")
      .eq("room_id", roomId)
      .in("id", missing)
      .then(({ data, error }) => {
        if (error || !data) {
          // Allow a retry the next time the list changes.
          for (const id of missing) requested.current.delete(id);
          return;
        }
        const found = new Map(data.map((row) => [row.id, rowToChatMessage(row)]));
        setFetched((previous) => {
          const next = new Map(previous);
          for (const id of missing) next.set(id, found.get(id) ?? null);
          return next;
        });
      });
  }, [messages, roomId]);

  const loadedById = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);

  return useCallback(
    (messageId: string): ChatMessage | null | undefined => loadedById.get(messageId) ?? fetched.get(messageId),
    [loadedById, fetched]
  );
}
