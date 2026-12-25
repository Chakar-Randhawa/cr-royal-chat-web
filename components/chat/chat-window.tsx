"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Download, Info, Loader2, MoreVertical, Phone, ShieldCheck, ShieldOff, UploadCloud, Video, WifiOff, X } from "lucide-react";
import { DisplayName } from "@/components/profile/display-name";
import { uploadVoiceNote } from "@/lib/voice-upload";
import { useHiddenMessages } from "@/hooks/use-hidden-messages";
import { useChatMessages } from "@/hooks/use-chat-messages";
import { useTypingIndicator } from "@/hooks/use-typing-indicator";
import { usePresence } from "@/hooks/use-presence";
import { useAttachmentUpload } from "@/hooks/use-attachment-upload";
import { useSecretChat } from "@/hooks/use-secret-chat";
import { useMessageReactions } from "@/hooks/use-message-reactions";
import { usePolls } from "@/hooks/use-polls";
import { useBlockUser } from "@/hooks/use-block-user";
import { useForwardMessage } from "@/hooks/use-forward-message";
import { useQuotedMessages } from "@/hooks/use-quoted-messages";
import { useCalling } from "@/context/calling-context";
import { createClient } from "@/lib/supabase/client";
import { buildConversationMarkdown, downloadMarkdown, type ExportableMessage } from "@/lib/export-conversation";
import { MessageBubble } from "@/components/chat/message-bubble";
import { MessageInput } from "@/components/chat/message-input";
import { TypingIndicator } from "@/components/chat/typing-indicator";
import { PresenceDot } from "@/components/chat/presence-dot";
import { formatLastSeen } from "@/lib/format-time";
import { ProfileAvatar } from "@/components/profile/avatar";
import { ThreadSidebar } from "@/components/chat/thread-sidebar";
import { PollComposerDialog } from "@/components/chat/poll-composer-dialog";
import { ForwardDialog } from "@/components/chat/forward-dialog";
import { ContactInfoSheet } from "@/components/chat/contact-info-sheet";
import { DeleteMessageDialog } from "@/components/chat/delete-message-dialog";
import { MessagesIllustration } from "@/components/illustrations/illustrations";
import { MessageListSkeleton } from "@/components/skeletons/skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { MESSAGE_MAX_LENGTH, type ChatMessage, type MessageMedia, type PresenceStatus } from "@/lib/chat-types";
import { canDeleteMessage, canEditMessage, canReplyToMessage, editableText } from "@/lib/message-actions";
import { messageSnippet } from "@/lib/message-preview";
import { buildQuotePreview } from "@/lib/quote";
import type { VoiceRecording } from "@/hooks/use-voice-recorder";

interface ChatWindowProps {
  roomId: string;
  selfUserId: string;
  selfUsername: string;
  otherUser: {
    id: string;
    username: string;
    avatarColor: string;
    status: PresenceStatus;
    lastSeenAt: string | null;
  };
}

export function ChatWindow({ roomId, selfUserId, selfUsername, otherUser }: ChatWindowProps) {
  const {
    messages,
    isLoadingInitial,
    isLoadingOlder,
    hasMore,
    isOnline,
    loadOlder,
    sendMessage,
    editMessage,
    deleteMessage,
    markDelivered,
    markRead,
    setDecryptedContent,
  } = useChatMessages(roomId, selfUserId);
  const getQuotedMessage = useQuotedMessages(roomId, messages);

  const { typingUsernames, notifyTyping } = useTypingIndicator(roomId, selfUserId, selfUsername);
  const presence = usePresence();
  const { attachment, startUpload, clearAttachment } = useAttachmentUpload(selfUserId);
  const { status: callStatus, startCall } = useCalling();
  const secretChat = useSecretChat(roomId, selfUserId);
  const { getReactions, toggleReaction } = useMessageReactions(roomId, selfUserId);
  const pollStore = usePolls(roomId, selfUserId);
  const { polls, loadPoll, createPoll, vote } = pollStore;
  const { isBlocked, block, unblock } = useBlockUser(selfUserId, otherUser.id);
  const { destinations, isLoading: destinationsLoading, canForward, forwardMessage } = useForwardMessage(
    selfUserId,
    roomId
  );
  const [selfDestructSeconds, setSelfDestructSeconds] = useState<number | null>(null);
  const [pollDialogOpen, setPollDialogOpen] = useState(false);
  const [forwardTarget, setForwardTarget] = useState<ChatMessage | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  // Ids, not message objects: the live copy in `messages` is always the
  // one used, so a target deleted or edited elsewhere is never stale.
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);

  const livePresence = presence[otherUser.id];
  const displayStatus = livePresence?.status ?? otherUser.status;
  const displayLastSeen = livePresence?.lastSeenAt ?? otherUser.lastSeenAt;

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const previousMessageCount = useRef(0);
  const dragCounterRef = useRef(0);
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Mark anything unread as delivered the moment this window mounts.
  useEffect(() => {
    void markDelivered();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  // Mark as read whenever the tab is focused and messages arrive
  // while focused — mirrors "double ticks turn blue while you're
  // looking at the conversation".
  useEffect(() => {
    function markIfFocused() {
      if (document.hasFocus()) void markRead();
    }
    markIfFocused();
    window.addEventListener("focus", markIfFocused);
    document.addEventListener("visibilitychange", markIfFocused);
    return () => {
      window.removeEventListener("focus", markIfFocused);
      document.removeEventListener("visibilitychange", markIfFocused);
    };
  }, [markRead, messages.length]);

  // Decrypt any Secret Chat messages that arrive once the session key
  // is ready. Runs whenever the message list changes or a handshake
  // completes — messages that already have decryptedContent (or a
  // recorded decryptionFailed) are skipped, so this settles quickly
  // rather than re-decrypting on every render.
  useEffect(() => {
    if (secretChat.status !== "ready") return;

    const pending = messages.filter(
      (m) => m.isEncrypted && m.decryptedContent === undefined && !m.decryptionFailed && m.iv
    );
    if (pending.length === 0) return;

    let cancelled = false;
    void (async () => {
      for (const message of pending) {
        if (cancelled) return;
        const plaintext = await secretChat.decrypt({ ciphertext: message.content, iv: message.iv! });
        if (!cancelled) setDecryptedContent(message.id, plaintext);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [messages, secretChat, setDecryptedContent]);

  const { hidden, hide } = useHiddenMessages(messages.map((m) => m.id));
  const messagesById = new Map(messages.map((m) => [m.id, m]));
  const replyTarget = replyTargetId ? messagesById.get(replyTargetId) ?? null : null;
  const editTarget = editTargetId ? messagesById.get(editTargetId) ?? null : null;
  const deleteTarget = deleteTargetId ? messagesById.get(deleteTargetId) ?? null : null;
  const openThreadMessage = openThreadId ? messagesById.get(openThreadId) ?? null : null;

  // A message that gets deleted (by its sender, in another tab or on
  // another device) while it is the reply / edit / delete target can no
  // longer be one — drop the composer state instead of leaving a dead bar.
  useEffect(() => {
    if (replyTargetId && (!replyTarget || replyTarget.deletedAt)) setReplyTargetId(null);
    if (editTargetId && (!editTarget || editTarget.deletedAt)) setEditTargetId(null);
    if (deleteTargetId && (!deleteTarget || deleteTarget.deletedAt)) setDeleteTargetId(null);
  }, [replyTargetId, replyTarget, editTargetId, editTarget, deleteTargetId, deleteTarget]);

  // Errors are transient: they clear themselves.
  useEffect(() => {
    if (!actionError) return;
    const timer = setTimeout(() => setActionError(null), 6000);
    return () => clearTimeout(timer);
  }, [actionError]);

  // The room changed: nothing from the previous conversation may carry over.
  useEffect(() => {
    setReplyTargetId(null);
    setEditTargetId(null);
    setDeleteTargetId(null);
    setActionError(null);
    setOpenThreadId(null);
    setContactOpen(false);
  }, [roomId]);

  // Load poll data for any message that carries one and isn't already loaded.
  useEffect(() => {
    for (const message of messages) {
      if (message.pollId && !polls[message.pollId]) {
        void loadPoll(message.pollId);
      }
    }
  }, [messages, polls, loadPoll]);

  // Auto-scroll to bottom on new messages, but only if the user was
  // already near the bottom (don't yank them down mid-scrollback).
  useEffect(() => {
    const grew = messages.length > previousMessageCount.current;
    previousMessageCount.current = messages.length;
    if (!grew) return;

    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 300) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el || isLoadingOlder || !hasMore) return;
    if (el.scrollTop < 120) {
      const previousHeight = el.scrollHeight;
      void loadOlder().then(() => {
        requestAnimationFrame(() => {
          if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight - previousHeight;
          }
        });
      });
    }
  }

  const handleSecretModeToggle = useCallback(() => {
    if (secretChat.status === "inactive" || secretChat.status === "failed") {
      secretChat.enable();
    } else {
      secretChat.disable();
    }
  }, [secretChat]);

  const handleSend = useCallback(
    async (content: string, media?: MessageMedia) => {
      const replyToId = replyTarget && canReplyToMessage(replyTarget) ? replyTarget.id : undefined;

      if (secretChat.status === "ready" && content.trim()) {
        const encrypted = await secretChat.encryptForSend(content.trim());
        if (encrypted) {
          // Ciphertext is base64 and longer than the plaintext (and
          // non-Latin text costs more bytes per character); the table
          // limit applies to what is actually stored.
          if (encrypted.ciphertext.length > MESSAGE_MAX_LENGTH) {
            setActionError("That message is too long to send in Secret Mode. Shorten it or split it up.");
            return;
          }
          await sendMessage(content, {
            media,
            encrypted,
            selfDestructSeconds: selfDestructSeconds ?? undefined,
            replyToId,
          });
          setReplyTargetId(null);
          return;
        }
        // Encryption failed unexpectedly (key vanished mid-session) —
        // fail closed rather than silently sending as plaintext in a
        // conversation the user believes is encrypted.
        return;
      }
      await sendMessage(content, { media, selfDestructSeconds: selfDestructSeconds ?? undefined, replyToId });
      setReplyTargetId(null);
    },
    [secretChat, sendMessage, selfDestructSeconds, replyTarget]
  );

  const startReply = useCallback((message: ChatMessage) => {
    setEditTargetId(null);
    setActionError(null);
    setReplyTargetId(message.id);
  }, []);

  const startEdit = useCallback((message: ChatMessage) => {
    setReplyTargetId(null);
    setActionError(null);
    setEditTargetId(message.id);
  }, []);

  const cancelEdit = useCallback(() => setEditTargetId(null), []);
  const cancelReply = useCallback(() => setReplyTargetId(null), []);

  const handleSaveEdit = useCallback(
    async (text: string): Promise<boolean> => {
      if (!editTarget) return false;
      const trimmed = text.trim();

      // Nothing changed: just leave edit mode, no round trip, no "edited" label.
      if (trimmed === editableText(editTarget).trim()) {
        setEditTargetId(null);
        return true;
      }
      if (!trimmed && !editTarget.media) {
        setActionError("A message can’t be empty. Delete it instead.");
        return false;
      }

      let encrypted: { ciphertext: string; iv: string } | undefined;
      if (editTarget.isEncrypted) {
        if (secretChat.status !== "ready") {
          setActionError("Turn Secret Mode back on to edit an encrypted message.");
          return false;
        }
        // A fresh IV for every edit: reusing one under AES-GCM would be a real cryptographic failure.
        const result = await secretChat.encryptForSend(trimmed);
        if (!result) {
          setActionError("Couldn’t encrypt your edit. Try again.");
          return false;
        }
        if (result.ciphertext.length > MESSAGE_MAX_LENGTH) {
          setActionError("That message is too long to send in Secret Mode. Shorten it or split it up.");
          return false;
        }
        encrypted = result;
      }

      const outcome = await editMessage(editTarget.id, trimmed, encrypted);
      if (!outcome.ok) {
        setActionError(outcome.error);
        return false;
      }
      setActionError(null);
      setEditTargetId(null);
      return true;
    },
    [editTarget, editMessage, secretChat]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    const outcome = await deleteMessage(deleteTarget.id);
    setIsDeleting(false);

    if (!outcome.ok) {
      setActionError(outcome.error);
      setDeleteTargetId(null);
      return;
    }
    if (replyTargetId === deleteTarget.id) setReplyTargetId(null);
    if (editTargetId === deleteTarget.id) setEditTargetId(null);
    setDeleteTargetId(null);
  }, [deleteTarget, deleteMessage, replyTargetId, editTargetId]);

  const jumpToMessage = useCallback((messageId: string) => {
    const el = scrollRef.current?.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`);
    if (!el) return; // the original is older than what has been loaded
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMessageId(messageId);
    setTimeout(() => setHighlightedMessageId((current) => (current === messageId ? null : current)), 1600);
  }, []);

  const handleDragEnter = useCallback((e: DragEvent) => {
    e.preventDefault();
    if (!e.dataTransfer.types.includes("Files")) return;
    dragCounterRef.current += 1;
    setIsDraggingFile(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent) => {
    e.preventDefault();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDraggingFile(false);
    }
  }, []);

  const handleDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDraggingFile(false);
      const file = e.dataTransfer.files?.[0];
      if (file) void startUpload(file);
    },
    [startUpload]
  );

  const handleCreatePoll = useCallback(
    async (question: string, options: string[]) => {
      const pollId = await createPoll(question, options);
      if (!pollId) return;
      // A poll is carried by a message the same way an attachment is —
      // insert a message whose only payload is the poll reference.
      await sendMessage("", { pollId });
    },
    [createPoll, sendMessage]
  );

  const handleVoiceNote = useCallback(
    async (recording: VoiceRecording) => {
      const media = await uploadVoiceNote(selfUserId, recording);
      if (!media) return;

      await sendMessage("", {
        media: media,
      });
    },
    [selfUserId, sendMessage]
  );

  const handleForward = useCallback(
    async (destinationRoomIds: string[]) => {
      if (!forwardTarget) return;
      await forwardMessage(forwardTarget, destinationRoomIds);
      setForwardTarget(null);
    },
    [forwardTarget, forwardMessage]
  );

  const handleExport = useCallback(async () => {
    setIsExporting(true);
    const supabase = createClient();

    const { data } = await supabase
      .from("messages")
      .select("*")
      .eq("room_id", roomId)
      .is("parent_id", null)
      .order("created_at", { ascending: true });

    setIsExporting(false);
    if (!data) return;

    const exportable: ExportableMessage[] = data.map((row) => ({
      id: row.id,
      roomId: row.room_id,
      senderId: row.sender_id,
      content: row.content,
      status: row.read_status,
      createdAt: row.created_at,
      parentId: row.parent_id,
      media: row.media_meta
        ? {
            url: row.media_meta.url,
            type: row.media_meta.type,
            size: row.media_meta.size,
          }
        : null,
      isEncrypted: row.is_encrypted,
      iv: row.iv,
      selfDestructSeconds: row.self_destruct_seconds,
      expiresAt: row.expires_at,
      isAiGenerated: row.is_ai_generated,
      pollId: row.poll_id,
      isForwarded: row.is_forwarded,
      replyToId: row.reply_to_id,
      editedAt: row.edited_at,
      deletedAt: row.deleted_at,
      // Reuse this session's already-decrypted plaintext where
      // available (matches what's currently on screen); a message
      // encrypted under a session this client never had the key for
      // stays unreadable, exactly as it should.
      decryptedContent: messages.find((m) => m.id === row.id)?.decryptedContent,
      senderUsername: row.sender_id === selfUserId ? selfUsername : otherUser.username,
    }));

    const markdown = buildConversationMarkdown(exportable, otherUser.username);
    downloadMarkdown(`cr-royal-chat-${otherUser.username}-${Date.now()}.md`, markdown);
  }, [roomId, messages, selfUserId, selfUsername, otherUser.username]);

  return (
    <div
      className="relative flex h-full min-h-0 flex-col"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {isDraggingFile && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-background/90 backdrop-blur-sm animate-fade-in">
          <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-dashed border-primary">
            <UploadCloud className="h-9 w-9 text-primary" />
          </div>
          <p className="text-sm font-medium">Drop to send</p>
        </div>
      )}

      <header className="flex items-center gap-3 border-b border-border bg-card px-4 py-3">
        <Link
          href="/dashboard/chat"
          aria-label="Back to chats"
          className="text-muted-foreground hover:text-foreground md:hidden"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <button
          type="button"
          onClick={() => setContactOpen(true)}
          aria-label={`View contact info for @${otherUser.username}`}
          className="flex min-w-0 items-center gap-3 rounded-lg py-1 pr-2 text-left transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="relative">
            <ProfileAvatar username={otherUser.username} color={otherUser.avatarColor} size="sm" />
            <span className="absolute -bottom-0.5 -right-0.5">
              <PresenceDot status={displayStatus} />
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <DisplayName username={otherUser.username} />
              {secretChat.status === "ready" && (
                <span title="Secret Chat — end-to-end encrypted">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                </span>
              )}
            </div>
            <div className="text-xs text-muted-foreground">
              {formatLastSeen(displayStatus, displayLastSeen)}
            </div>
          </div>
        </button>

        <div className="ml-auto flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={callStatus !== "idle" || isBlocked}
            onClick={() =>
              void startCall(
                roomId,
                { userId: otherUser.id, username: otherUser.username, avatarColor: otherUser.avatarColor },
                "audio"
              )
            }
            aria-label="Start voice call"
            className="h-9 w-9 p-0"
          >
            <Phone className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={callStatus !== "idle" || isBlocked}
            onClick={() =>
              void startCall(
                roomId,
                { userId: otherUser.id, username: otherUser.username, avatarColor: otherUser.avatarColor },
                "video"
              )
            }
            aria-label="Start video call"
            className="h-9 w-9 p-0"
          >
            <Video className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBlocked}
            onClick={() => setPollDialogOpen(true)}
            aria-label="Create a poll"
            className="h-9 w-9 p-0"
          >
            <BarChart3 className="h-4 w-4" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="sm" aria-label="More options" className="h-9 w-9 p-0">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onSelect={() => setContactOpen(true)}>
                <Info className="mr-2 h-4 w-4" />
                Contact info
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleExport()} disabled={isExporting}>
                <Download className="mr-2 h-4 w-4" />
                {isExporting ? "Exporting…" : "Export conversation"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void (isBlocked ? unblock() : block())}>
                {isBlocked ? (
                  <>
                    <ShieldCheck className="mr-2 h-4 w-4" /> Unblock @{otherUser.username}
                  </>
                ) : (
                  <>
                    <ShieldOff className="mr-2 h-4 w-4" /> Block @{otherUser.username}
                  </>
                )}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {isBlocked && (
        <div className="flex items-center justify-center gap-2 bg-destructive/10 px-4 py-1.5 text-xs text-destructive">
          <ShieldOff className="h-3.5 w-3.5" />
          You&rsquo;ve blocked @{otherUser.username}. Unblock to send messages or call.
        </div>
      )}

      {!isOnline && (
        <div className="flex items-center justify-center gap-2 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-500">
          <WifiOff className="h-3.5 w-3.5" />
          You&rsquo;re offline — messages will send automatically when you&rsquo;re back.
        </div>
      )}

      <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-4 py-4">
        {isLoadingInitial ? (
          <MessageListSkeleton />
        ) : (
          <div className="space-y-2">
            {isLoadingOlder && (
              <div className="flex justify-center py-2">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            )}
            {messages.length === 0 && (
              <EmptyState
                compact
                illustration={<MessagesIllustration />}
                title={`Say hello to @${otherUser.username} 👋`}
                description="Messages you send here are only visible to the two of you."
              />
            )}
            {messages.filter((m) => !hidden.has(m.id)).map((message) => (
              <MessageBubble
                onHide={(m) => void hide(m.id)}
                key={message.id}
                message={message}
                isOwn={message.senderId === selfUserId}
                onOpenThread={(m) => setOpenThreadId(m.id)}
                reactions={getReactions(message.id)}
                onToggleReaction={(emoji) => void toggleReaction(message.id, emoji)}
                poll={message.pollId ? polls[message.pollId] : undefined}
                onVotePoll={message.pollId ? (index) => void vote(message.pollId!, index) : undefined}
                otherUser={{ username: otherUser.username, avatarColor: otherUser.avatarColor }}
                onForward={setForwardTarget}
                canForward={canForward(message)}
                quote={
                  message.replyToId
                    ? buildQuotePreview(message.replyToId, getQuotedMessage(message.replyToId), {
                        selfUserId,
                        selfName: selfUsername,
                        otherName: otherUser.username,
                      })
                    : null
                }
                onJumpToQuote={jumpToMessage}
                onReply={startReply}
                canReply={!isBlocked && canReplyToMessage(message)}
                onEdit={startEdit}
                canEdit={!isBlocked && canEditMessage(message, selfUserId)}
                onDelete={(m) => setDeleteTargetId(m.id)}
                canDelete={canDeleteMessage(message, selfUserId)}
                isHighlighted={highlightedMessageId === message.id}
              />
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 bg-destructive/10 px-4 py-1.5 text-xs text-destructive"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss"
            className="shrink-0 rounded p-0.5 hover:bg-destructive/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <TypingIndicator usernames={typingUsernames} />

      <MessageInput
        onSend={(content, media) => void handleSend(content, media)}
        onTyping={notifyTyping}
        disabled={isBlocked}
        attachment={attachment}
        onAttachFile={(file) => void startUpload(file)}
        onClearAttachment={clearAttachment}
        secretMode={{ status: secretChat.status, onToggle: handleSecretModeToggle }}
        selfDestruct={{ seconds: selfDestructSeconds, onChange: setSelfDestructSeconds }}
        onSendVoiceNote={(recording) => void handleVoiceNote(recording)}
        replyingTo={
          replyTarget
            ? {
                messageId: replyTarget.id,
                label: replyTarget.senderId === selfUserId ? "yourself" : `@${otherUser.username}`,
                snippet: messageSnippet(replyTarget),
              }
            : null
        }
        onCancelReply={cancelReply}
        editing={
          editTarget
            ? { messageId: editTarget.id, initialText: editableText(editTarget), snippet: messageSnippet(editTarget) }
            : null
        }
        onSaveEdit={handleSaveEdit}
        onCancelEdit={cancelEdit}
      />

      <PollComposerDialog open={pollDialogOpen} onOpenChange={setPollDialogOpen} onCreate={handleCreatePoll} />

      <ForwardDialog
        open={forwardTarget !== null}
        onOpenChange={(open) => !open && setForwardTarget(null)}
        destinations={destinations}
        isLoading={destinationsLoading}
        onForward={handleForward}
      />

      <ContactInfoSheet
        open={contactOpen}
        onOpenChange={setContactOpen}
        username={otherUser.username}
        avatarColor={otherUser.avatarColor}
        userId={otherUser.id}
        status={displayStatus}
        presenceText={formatLastSeen(displayStatus, displayLastSeen)}
        isBlocked={isBlocked}
        onToggleBlock={() => void (isBlocked ? unblock() : block())}
        isSecretActive={secretChat.status === "ready"}
      />

      <DeleteMessageDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTargetId(null)}
        otherUsername={otherUser.username}
        isDeleting={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
      />

      <ThreadSidebar
        roomId={roomId}
        selfUserId={selfUserId}
        rootMessage={openThreadMessage}
        onClose={() => setOpenThreadId(null)}
        polls={pollStore}
        otherUsername={otherUser.username}
        getReactions={getReactions}
        onToggleReaction={(id, emoji) => void toggleReaction(id, emoji)}
      />
    </div>
  );
}
