"use client";

import { useCallback, useEffect, useState } from "react";
import { editErrorMessage } from "@/lib/message-actions";
import { deleteErrorMessage } from "@/lib/message-actions";
import { storagePathFromPublicUrl } from "@/lib/message-actions";
import { createClient } from "@/lib/supabase/client";
import type { ChatMessage, MessageMedia } from "@/lib/chat-types";
import { buildMessageInsert, rowToChatMessage } from "@/lib/message-mapper";
import type { Database } from "@/types/database.types";

type MessageRow = Database["public"]["Tables"]["messages"]["Row"];

interface UseThreadMessagesResult {
  editReply: (id: string, text: string) => Promise<{ ok: boolean; error?: string }>;
  deleteReply: (id: string) => Promise<{ ok: boolean; error?: string }>;
  replies: ChatMessage[];
  isLoading: boolean;
  sendReply: (content: string, media?: MessageMedia) => Promise<void>;
}

export function useThreadMessages(
  roomId: string,
  parentMessageId: string,
  selfUserId: string
): UseThreadMessagesResult {
  const supabase = createClient();
  const [replies, setReplies] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setReplies([]);

    async function loadReplies() {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("parent_id", parentMessageId)
        .order("created_at", { ascending: true });

      if (cancelled) return;
      if (!error && data) {
        setReplies(data.map(rowToChatMessage));
      }
      setIsLoading(false);
    }

    void loadReplies();

    return () => {
      cancelled = true;
    };
  }, [parentMessageId, supabase]);

  useEffect(() => {
    const channel = supabase
      .channel(`thread:${parentMessageId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `parent_id=eq.${parentMessageId}`,
        },
        (payload) => {
          const incoming = rowToChatMessage(payload.new as MessageRow);
          setReplies((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            const optimisticIndex = prev.findIndex(
              (m) => m.isOptimistic && m.senderId === incoming.senderId && m.content === incoming.content
            );
            if (optimisticIndex !== -1) {
              const next = [...prev];
              next[optimisticIndex] = incoming;
              return next;
            }
            return [...prev, incoming];
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages", filter: `parent_id=eq.${parentMessageId}` },
        (payload) => {
          const updated = rowToChatMessage(payload.new as MessageRow);
          setReplies((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [parentMessageId, supabase]);

  const editReply = useCallback(
    async (id: string, text: string) => {
      const { data, error } = await supabase.rpc("edit_message", { p_message_id: id, p_content: text, p_iv: null });
      if (error || !data) return { ok: false as const, error: editErrorMessage(error?.message) };
      const updated = rowToChatMessage(data as MessageRow);
      setReplies((prev) => prev.map((m) => (m.id === id ? updated : m)));
      return { ok: true as const };
    },
    [supabase]
  );

  const deleteReply = useCallback(
    async (id: string) => {
      const { data: orphanedUrl, error } = await supabase.rpc("delete_message", { p_message_id: id });
      if (error) return { ok: false as const, error: deleteErrorMessage(error.message) };
      setReplies((prev) =>
        prev.map((m) => (m.id === id ? { ...m, content: "", media: null, deletedAt: new Date().toISOString() } : m))
      );
      if (orphanedUrl) {
        const path = storagePathFromPublicUrl(orphanedUrl, "chat-attachments");
        if (path?.startsWith(`${selfUserId}/`)) await supabase.storage.from("chat-attachments").remove([path]);
      }
      return { ok: true as const };
    },
    [supabase, selfUserId]
  );

  const sendReply = useCallback(
    async (content: string, media?: MessageMedia) => {
      const trimmed = content.trim();
      if (!trimmed && !media) return;

      const optimisticId = `optimistic-${crypto.randomUUID()}`;
      const optimisticMessage: ChatMessage = {
        id: optimisticId,
        roomId,
        senderId: selfUserId,
        content: trimmed,
        status: "sent",
        createdAt: new Date().toISOString(),
        parentId: parentMessageId,
        media: media ?? null,
        isEncrypted: false,
        iv: null,
        selfDestructSeconds: null,
        expiresAt: null,
        isAiGenerated: false,
        pollId: null,
        isForwarded: false,
        replyToId: null,
        editedAt: null,
        deletedAt: null,
        optimisticId,
        isOptimistic: true,
      };

      setReplies((prev) => [...prev, optimisticMessage]);

      const { data, error } = await supabase
        .from("messages")
        .insert(
          buildMessageInsert({
            roomId,
            senderId: selfUserId,
            content: trimmed,
            parentId: parentMessageId,
            media,
          })
        )
        .select()
        .single();

      if (error || !data) {
        setReplies((prev) =>
          prev.map((m) =>
            m.id === optimisticId ? { ...m, isOptimistic: false, failedToSend: true } : m
          )
        );
        return;
      }

      const confirmed = rowToChatMessage(data);
      setReplies((prev) => {
        const next = prev.map((m) => (m.id === optimisticId ? confirmed : m));
        const seen = new Set<string>();
        return next.filter((m) => {
          if (seen.has(m.id)) return false;
          seen.add(m.id);
          return true;
        });
      });
    },
    [roomId, parentMessageId, selfUserId, supabase]
  );

  return { editReply, deleteReply, replies, isLoading, sendReply };
}
