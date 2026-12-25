"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GroupCall } from "@/components/groups/group-call";
import { GroupPhoto } from "@/components/groups/group-photo";
import { MarkdownRenderer } from "@/components/chat/markdown-renderer";
import { MessageInput } from "@/components/chat/message-input";
import { MessageAttachment } from "@/components/chat/message-attachment";
import { useAttachmentUpload } from "@/hooks/use-attachment-upload";
import { uploadVoiceNote } from "@/lib/voice-upload";
import type { MessageMedia } from "@/lib/chat-types";

const EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

interface Message { id: string; sender_id: string; content: string; created_at: string; media: MessageMedia | null; reply_to: string | null; edited_at: string | null }
interface Member { user_id: string; role: string; is_muted: boolean; username: string }

export function GroupChat({ groupId, name, selfUserId }: { groupId: string; name: string; selfUserId: string }) {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [showMembers, setShowMembers] = useState(false);
  const [editing, setEditing] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [reactions, setReactions] = useState<{ message_id: string; user_id: string; emoji: string }[]>([]);
  const [title, setTitle] = useState(name);
  const [newName, setNewName] = useState(name);
  const { attachment, startUpload, clearAttachment } = useAttachmentUpload(selfUserId);
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const merge = useCallback((incoming: Message[]) => {
    setMessages((prev) => {
      const byId = new Map([...prev, ...incoming].map((m) => [m.id, m]));
      return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
    });
  }, []);

  const loadMembers = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase.from("group_members").select("user_id, role, is_muted").eq("group_id", groupId);
    const { data: people } = await supabase.from("profiles").select("id, username").in("id", (data ?? []).map((m) => m.user_id));
    setMembers((data ?? []).map((m) => ({ ...m, username: (people?.find((p) => p.id === m.user_id)?.username as string) ?? "unknown" })));
  }, [groupId]);

  const messageIds = messages.map((m) => m.id).join(",");
  const loadReactions = useCallback(async () => {
    if (!messageIds) return;
    const { data } = await createClient().from("group_reactions").select("*").in("message_id", messageIds.split(","));
    setReactions(data ?? []);
  }, [messageIds]);

  useEffect(() => {
    void loadReactions();
    const supabase = createClient();
    const channel = supabase
      .channel(`group-reactions:${groupId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "group_reactions" }, () => void loadReactions())
      .subscribe();
    return () => void supabase.removeChannel(channel);
  }, [groupId, loadReactions]);

  async function react(messageId: string, emoji: string) {
    const table = createClient().from("group_reactions");
    const mine = reactions.find((r) => r.message_id === messageId && r.user_id === selfUserId);
    const { error } =
      mine?.emoji === emoji
        ? await table.delete().eq("message_id", messageId).eq("user_id", selfUserId)
        : mine
          ? await table.update({ emoji }).eq("message_id", messageId).eq("user_id", selfUserId)
          : await table.insert({ message_id: messageId, emoji });
    if (error) setError("Could not save your reaction.");
    await loadReactions();
  }

  async function adminCall(request: PromiseLike<{ error: unknown }>) {
    const { error } = await request;
    setError(error ? "That change could not be saved." : "");
    await loadMembers();
    return !error;
  }

  useEffect(() => {
    const supabase = createClient();
    async function load() {
      const { data, error } = await supabase.from("group_messages").select("*").eq("group_id", groupId).order("created_at", { ascending: false }).limit(100);
      if (error) setError("Could not load messages.");
      else merge(data as Message[]);
    }
    void loadMembers();
    const channel = supabase
      .channel(`group:${groupId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "group_messages", filter: `group_id=eq.${groupId}` }, (payload) => {
        merge([payload.new as Message]);
        void loadMembers(); // a new member may have just spoken
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "group_messages", filter: `group_id=eq.${groupId}` }, (payload) => merge([payload.new as Message]))
      // Delete events cannot be filtered; unknown ids are simply ignored.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "group_messages" }, (payload) => {
        setMessages((prev) => prev.filter((m) => m.id !== payload.old.id));
      })
      // Load after subscribing so nothing falls between the two.
      .subscribe((state) => {
        if (state === "SUBSCRIBED") void load();
      });
    void load();
    return () => void supabase.removeChannel(channel);
  }, [groupId, merge, loadMembers]);

  // Mark read on open and on each new message, but only while the tab is visible.
  useEffect(() => {
    function markRead() {
      if (document.visibilityState === "visible") void createClient().rpc("mark_group_read", { p_group: groupId }).then();
    }
    markRead();
    document.addEventListener("visibilitychange", markRead);
    return () => document.removeEventListener("visibilitychange", markRead);
  }, [groupId, messages.length]);

  useEffect(() => endRef.current?.scrollIntoView({ block: "end" }), [messages.length]);

  async function send(content: string, media?: MessageMedia) {
    const reply = replyTo?.id ?? null;
    setReplyTo(null);
    const { data, error } = await createClient().from("group_messages").insert({ group_id: groupId, content: content.trim(), media: media ?? null, reply_to: reply }).select().single();
    if (error) return setError(`Message not sent: ${content || "attachment"}`);
    merge([data as Message]);
    // Best effort: the message is already sent whether or not the push works.
    void fetch("/api/notifications/dispatch-group", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId: data.id }) }).catch(() => {});
    setError("");
  }

  async function add() {
    const { error } = await createClient().rpc("add_group_member", { p_group: groupId, p_username: username.trim() });
    if (error) return setError(error.message.includes("user_not_found") ? "No user with that username." : "Could not add that user.");
    setUsername("");
    setError("");
    await loadMembers();
  }

  async function remove(userId: string) {
    const { error } = await createClient().rpc("remove_group_member", { p_group: groupId, p_user: userId });
    if (error) return setError("Could not remove that member.");
    if (userId === selfUserId) router.push("/dashboard/groups");
    else await loadMembers();
  }

  const self = members.find((m) => m.user_id === selfUserId);
  async function saveEdit(content: string) {
    if (!editing) return false;
    const { error } = await createClient().rpc("edit_group_message", { p_id: editing.id, p_content: content });
    if (error) {
      setError("Could not edit the message.");
      return false;
    }
    merge([{ ...editing, content: content.trim(), edited_at: new Date().toISOString() }]);
    setEditing(null);
    return true;
  }

  async function removeMessage(id: string) {
    if (!window.confirm("Delete this message for everyone?")) return;
    const { error } = await createClient().rpc("delete_group_message", { p_id: id });
    if (error) return setError("Could not delete the message.");
    setMessages((prev) => prev.filter((m) => m.id !== id));
  }

  const isAdmin = members.some((m) => m.user_id === selfUserId && m.role === "admin");
  const nameOf = (id: string) => members.find((m) => m.user_id === id)?.username ?? "former member";

  return (
    <main className="flex h-full min-h-0 w-full flex-col">
      <header className="flex items-center gap-3 border-b border-border p-3">
        <Link href="/dashboard/groups" aria-label="Back to groups">←</Link>
        <GroupPhoto groupId={groupId} canChange={isAdmin} />
        <h1 className="min-w-0 flex-1 truncate font-semibold">{title}</h1>
        <Button size="sm" variant="ghost" aria-pressed={self?.is_muted ?? false} onClick={() => void adminCall(createClient().rpc("set_group_muted", { p_group: groupId, p_muted: !self?.is_muted }))}>
          {self?.is_muted ? "Unmute" : "Mute"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setShowMembers(!showMembers)}>Members ({members.length})</Button>
      </header>

      <GroupCall groupId={groupId} onStarted={() => void send("📞 I’m in a group call. Open the group and tap Join.")} />

      {showMembers && (
        <section className="max-h-64 space-y-2 overflow-y-auto border-b border-border p-3 text-sm">
          {members.map((m) => (
            <div key={m.user_id} className="flex items-center justify-between">
              <span>@{m.username}{m.role === "admin" && " · admin"}</span>
              {isAdmin && m.role !== "admin" && (
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => void adminCall(createClient().rpc("make_group_admin", { p_group: groupId, p_user: m.user_id }))}>Make admin</Button>
              )}
              {(isAdmin || m.user_id === selfUserId) && (
                <Button size="sm" variant="ghost" onClick={() => void remove(m.user_id)}>{m.user_id === selfUserId ? "Leave" : "Remove"}</Button>
              )}
            </div>
          ))}
          {isAdmin && (
            <form className="flex gap-2" onSubmit={async (e) => {
              e.preventDefault();
              if (await adminCall(createClient().rpc("rename_group", { p_group: groupId, p_name: newName }))) setTitle(newName.trim());
            }}>
              <Input aria-label="Group name" maxLength={60} value={newName} onChange={(e) => setNewName(e.target.value)} />
              <Button type="submit" size="sm" disabled={!newName.trim()}>Rename</Button>
            </form>
          )}
          {isAdmin && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
              <Input aria-label="Username to add" placeholder="Add by username" value={username} onChange={(e) => setUsername(e.target.value)} />
              <Button type="submit" size="sm" disabled={!username.trim()}>Add</Button>
            </form>
          )}
        </section>
      )}

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {messages.map((m) => (
          <div key={m.id} className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${m.sender_id === selfUserId ? "ml-auto bg-primary text-primary-foreground" : "bg-secondary"}`}>
            {m.sender_id !== selfUserId && <p className="text-xs font-semibold">@{nameOf(m.sender_id)}</p>}
            {m.reply_to && (
              <p className="mb-1 truncate border-l-2 pl-2 text-xs opacity-70">
                {messages.find((r) => r.id === m.reply_to)?.content || "Earlier message"}
              </p>
            )}
            {m.media && (m.media.type.startsWith("audio/") ? <audio controls src={m.media.url} className="max-w-full" /> : <MessageAttachment media={m.media} />)}
            {m.content && <MarkdownRenderer content={m.content} />}
            {m.edited_at && <span className="text-[10px] opacity-60">edited</span>}
            <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
              {EMOJIS.map((emoji) => {
                const count = reactions.filter((r) => r.message_id === m.id && r.emoji === emoji).length;
                return count ? (
                  <button key={emoji} type="button" onClick={() => void react(m.id, emoji)} className="rounded-full bg-background/60 px-1.5 text-foreground">{emoji} {count}</button>
                ) : null;
              })}
              <select aria-label="React" value="" onChange={(e) => void react(m.id, e.target.value)} className="bg-transparent opacity-70">
                <option value="" disabled>☺</option>
                {EMOJIS.map((emoji) => <option key={emoji}>{emoji}</option>)}
              </select>
              <button type="button" onClick={() => setReplyTo(m)} className="opacity-70">Reply</button>
              {m.sender_id === selfUserId && m.content && <button type="button" onClick={() => setEditing(m)} className="opacity-70">Edit</button>}
              {(m.sender_id === selfUserId || isAdmin) && <button type="button" onClick={() => void removeMessage(m.id)} className="opacity-70">Delete</button>}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {error && <p role="alert" className="px-3 text-xs text-destructive">{error}</p>}
      <MessageInput
        onSend={(content, media) => {
          void send(content, media);
          if (media) clearAttachment();
        }}
        onTyping={() => {}}
        attachment={attachment}
        onAttachFile={(file) => void startUpload(file)}
        onClearAttachment={clearAttachment}
        onSendVoiceNote={async (recording) => {
          const media = await uploadVoiceNote(selfUserId, recording);
          if (media) await send("", media);
          else setError("Voice note could not be uploaded.");
        }}
        replyingTo={replyTo ? { messageId: replyTo.id, label: `@${nameOf(replyTo.sender_id)}`, snippet: replyTo.content || "Attachment" } : null}
        onCancelReply={() => setReplyTo(null)}
        editing={editing ? { messageId: editing.id, initialText: editing.content, snippet: editing.content } : null}
        onSaveEdit={saveEdit}
        onCancelEdit={() => setEditing(null)}
      />
    </main>
  );
}
