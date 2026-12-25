"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface StoryFooterProps {
  storyId: string;
  isOwn: boolean;
  selfUserId: string;
  username: string;
  onTypingChange: (typing: boolean) => void;
}

/** Own story: who has seen it. Someone else's: reply by direct message. */
export function StoryFooter({ storyId, isOwn, selfUserId, username, onTypingChange }: StoryFooterProps) {
  const [viewers, setViewers] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (!isOwn) return;
    let cancelled = false;
    void (async () => {
      const supabase = createClient();
      const { data: views } = await supabase
        .from("story_views")
        .select("viewer_id")
        .eq("story_id", storyId)
        .neq("viewer_id", selfUserId);
      const ids = (views ?? []).map((v) => v.viewer_id);
      const { data } = ids.length
        ? await supabase.from("profiles").select("username").in("id", ids)
        : { data: [] };
      if (!cancelled) setViewers((data ?? []).map((p) => `@${p.username}`));
    })();
    return () => {
      cancelled = true;
    };
  }, [storyId, isOwn, selfUserId]);

  async function sendReply() {
    const reply = text.trim();
    if (!reply || isSending) return;
    setIsSending(true);
    const supabase = createClient();
    const { data: roomId } = await supabase.rpc("get_or_create_direct_room", { p_other_username: username });
    const failed =
      !roomId ||
      (await supabase
        .from("messages")
        .insert({ room_id: roomId, sender_id: selfUserId, content: `Replied to your story: ${reply}` }))
        .error !== null;
    setIsSending(false);
    setStatus(failed ? "Reply could not be sent." : "Reply sent.");
    if (!failed) setText("");
  }

  if (isOwn) {
    return (
      <p className="max-h-24 overflow-y-auto px-4 py-3 text-center text-xs text-white/80">
        {viewers.length ? `Seen by ${viewers.length}: ${viewers.join(", ")}` : "No views yet"}
      </p>
    );
  }

  return (
    <div className="px-3 py-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void sendReply();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => onTypingChange(true)}
          onBlur={() => onTypingChange(false)}
          maxLength={1000}
          aria-label={`Reply to @${username}`}
          placeholder="Reply…"
          className="min-w-0 flex-1 rounded-full border border-white/30 bg-transparent px-4 py-2 text-sm text-white"
        />
        <button type="submit" disabled={isSending || !text.trim()} className="text-sm font-medium text-white disabled:opacity-40">
          Send
        </button>
      </form>
      {status && <p role="status" className="pt-1 text-center text-xs text-white/80">{status}</p>}
    </div>
  );
}
