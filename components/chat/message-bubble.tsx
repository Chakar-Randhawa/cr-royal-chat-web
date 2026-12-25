"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Ban,
  Bot,
  Check,
  CheckCheck,
  Clock,
  Copy,
  CornerUpLeft,
  Forward,
  Loader2,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  ShieldAlert,
  Timer,
  Trash2,
} from "lucide-react";
import { useMyPrivacy } from "@/hooks/use-my-privacy";
import { cn } from "@/lib/utils";
import { MarkdownRenderer } from "@/components/chat/markdown-renderer";
import { MessageAttachment } from "@/components/chat/message-attachment";
import { ReactionTrigger, ReactionPillRow } from "@/components/chat/reaction-picker";
import { PollCard } from "@/components/chat/poll-card";
import { ReadReceiptModal } from "@/components/chat/read-receipt-modal";
import { QuoteBlock } from "@/components/chat/quote-block";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useIsNarrowViewport } from "@/hooks/use-viewport-width";
import type { ReactionEmoji, ReactionSummary } from "@/hooks/use-message-reactions";
import type { PollData } from "@/hooks/use-polls";
import type { ChatMessage } from "@/lib/chat-types";
import { DELETED_MESSAGE_LABEL } from "@/lib/message-preview";
import type { QuotePreview } from "@/lib/quote";

/** Relative on narrow viewports (mobile — screen space is precious,
 * "3m ago" says more per pixel than a clock time does), exact on wide
 * ones (desktop — plenty of room, and an exact time is more useful
 * once you're not glancing at a phone). */
function useDynamicTimeFormatter() {
  const isNarrow = useIsNarrowViewport();

  return (iso: string): string => {
    if (!isNarrow) {
      return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }

    const diffMs = Date.now() - new Date(iso).getTime();
    const diffMinutes = Math.floor(diffMs / 60_000);
    if (diffMinutes < 1) return "now";
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
  };
}

function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.ceil(msRemaining / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

function SelfDestructBadge({ expiresAt }: { expiresAt: string }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const remaining = new Date(expiresAt).getTime() - now;

  return (
    <span className="flex items-center gap-0.5" title="This message will disappear">
      <Timer className="h-3 w-3" />
      {formatCountdown(remaining)}
    </span>
  );
}

function MessageStatusIcon({ message }: { message: ChatMessage }) {
  if (message.failedToSend) {
    return <AlertCircle className="h-3.5 w-3.5 text-destructive" />;
  }
  if (message.isQueuedOffline) {
    return <Clock className="h-3.5 w-3.5 opacity-70" />;
  }
  if (message.isOptimistic) {
    return <Loader2 className="h-3.5 w-3.5 animate-spin opacity-70" />;
  }
  if (message.status === "read") {
    return <CheckCheck className="h-3.5 w-3.5 text-sky-300" />;
  }
  if (message.status === "delivered") {
    return <CheckCheck className="h-3.5 w-3.5 opacity-70" />;
  }
  return <Check className="h-3.5 w-3.5 opacity-70" />;
}

function MessageBody({ message }: { message: ChatMessage }) {
  if (!message.isEncrypted) {
    return message.content ? (
      <div className="chat-text">
        <MarkdownRenderer content={message.content} />
      </div>
    ) : null;
  }

  if (message.decryptedContent !== undefined) {
    return (
      <div className="chat-text">
        <MarkdownRenderer content={message.decryptedContent} />
      </div>
    );
  }

  if (message.decryptionFailed) {
    return (
      <p className="flex items-center gap-1.5 text-sm italic opacity-80">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
        Can&rsquo;t decrypt — this message is from a different Secret Chat session
      </p>
    );
  }

  return (
    <p className="flex items-center gap-1.5 text-sm italic opacity-70">
      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
      Decrypting…
    </p>
  );
}

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  /** Omit to hide the "Reply in thread" affordance entirely — used
   * inside the thread sidebar itself, where nested threads-of-threads
   * aren't supported. */
  onOpenThread?: (message: ChatMessage) => void;
  /** Omit to hide reactions entirely (used in contexts where reactions
   * aren't wired up yet, e.g. the thread sidebar in this sub-phase). */
  reactions?: ReactionSummary[];
  onToggleReaction?: (emoji: ReactionEmoji) => void;
  /** Present only when message.pollId is set — the poll's live data. */
  poll?: PollData;
  onVotePoll?: (optionIndex: number) => void;
  /** Enables the read-receipt modal on own messages' status ticks.
   * Omitted for Secret Chat messages (encrypted) and inside contexts
   * where it doesn't make sense (thread sidebar, in this sub-phase). */
  otherUser?: { username: string; avatarColor: string };
  /** Omit to hide the forward action — encrypted messages and polls
   * disable it automatically via canForward regardless. */
  onForward?: (message: ChatMessage) => void;
  canForward?: boolean;
  /** The message this one quotes, already resolved by the parent. */
  quote?: QuotePreview | null;
  onJumpToQuote?: (messageId: string) => void;
  /** Each action shows only when its handler is given AND the matching can* flag is true. */
  onReply?: (message: ChatMessage) => void;
  canReply?: boolean;
  onEdit?: (message: ChatMessage) => void;
  canEdit?: boolean;
  onDelete?: (message: ChatMessage) => void;
  onHide?: (message: ChatMessage) => void;
  canDelete?: boolean;
  /** Briefly true after "jump to original" lands on this message. */
  isHighlighted?: boolean;
}

/**
 * Quick actions under a message. On touch devices (no hover) they are
 * always shown but as icons only — the text labels stay for screen
 * readers — so a long conversation is not a wall of captions.
 */
const ACTION_BUTTON_CLASSES =
  "flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground [@media(hover:none)]:p-1.5";
const TOUCH_ICON_ONLY = "[@media(hover:none)]:sr-only";

async function copyToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard access can be denied (insecure context, permissions); nothing useful to show.
  }
}

export function MessageBubble({
  message,
  isOwn,
  onOpenThread,
  reactions,
  onToggleReaction,
  poll,
  onVotePoll,
  otherUser,
  onForward,
  canForward,
  quote,
  onJumpToQuote,
  onReply,
  canReply,
  onEdit,
  canEdit,
  onDelete,
  canDelete,
  onHide,
  isHighlighted,
}: MessageBubbleProps) {
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const formatTime = useDynamicTimeFormatter();
  const { readReceipts } = useMyPrivacy();
  const shownStatus =
    message.status === "read" && (message.receiptHidden || !readReceipts) ? "delivered" : message.status;
  const [showReceipt, setShowReceipt] = useState(false);
  const isDeleted = Boolean(message.deletedAt);
  const canShowReceipt = isOwn && otherUser && !message.isEncrypted && !message.isOptimistic && !isDeleted;
  const copyableText = message.isEncrypted ? message.decryptedContent : message.content;
  const canCopy = !isDeleted && Boolean(copyableText);
  const showEdit = Boolean(onEdit && canEdit);
  const showDelete = Boolean(onDelete && canDelete);
  const showHide = Boolean(onHide) && !message.isOptimistic && !message.isQueuedOffline && !message.failedToSend;
  const hasMenu = canCopy || showEdit || showDelete || showHide;
  // Stickers float free of any bubble, like a sticker stuck on the conversation.
  const isSticker = message.media?.kind === "sticker";
  const highlightClasses = isHighlighted && "ring-2 ring-primary ring-offset-2 ring-offset-background";

  // A deleted message stays in the timeline as a quiet tombstone so
  // threads, quotes and the conversation's order still make sense.
  const deletedBubble = (
    <div
      className={cn(
        "rounded-2xl px-4 py-2.5 shadow-sm opacity-70",
        isOwn
          ? "rounded-br-sm bg-primary text-primary-foreground"
          : "rounded-bl-sm bg-secondary text-secondary-foreground",
        highlightClasses
      )}
    >
      <p className="flex items-center gap-1.5 text-sm italic">
        <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {DELETED_MESSAGE_LABEL}
      </p>
      <div
        className={cn(
          "mt-1 flex justify-end text-[10px]",
          isOwn ? "text-primary-foreground/70" : "text-muted-foreground"
        )}
      >
        <span>{formatTime(message.createdAt)}</span>
      </div>
    </div>
  );

  const liveBubble = (
    <div
      className={cn(
        isSticker ? "rounded-2xl text-foreground" : "overflow-hidden rounded-2xl shadow-sm",
        !isSticker && (message.media || message.pollId ? "p-1.5" : "px-4 py-2.5"),
        !isSticker &&
          (isOwn
            ? "rounded-br-sm bg-primary text-primary-foreground"
            : "rounded-bl-sm bg-secondary text-secondary-foreground"),
        message.isEncrypted && "ring-1 ring-inset ring-emerald-400/30",
        message.failedToSend && "opacity-60",
        highlightClasses
      )}
    >
      {quote && (
        <div
          className={
            isSticker
              ? "mb-1 rounded-2xl bg-secondary px-1.5 pt-1.5 text-secondary-foreground shadow-sm"
              : message.media || message.pollId
              ? "px-1.5 pt-1.5"
              : ""
          }
        >
          <QuoteBlock quote={quote} isOwn={isOwn && !isSticker} onJump={onJumpToQuote} />
        </div>
      )}
      {message.isForwarded && (
        <div
          className={cn(
            "mb-1 flex items-center gap-1 text-[10px] italic opacity-60",
            (message.media || message.pollId) && "px-2.5 pt-1"
          )}
        >
          <Forward className="h-3 w-3" />
          Forwarded
        </div>
      )}
      {message.media && (
        <div className={message.content ? "mb-1.5" : ""}>
          <MessageAttachment media={message.media} />
        </div>
      )}
      {message.pollId && poll && onVotePoll && <PollCard poll={poll} onVote={onVotePoll} />}
      {message.isAiGenerated && (
        <div
          className={cn(
            "mb-1 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide opacity-70",
            (message.media || message.pollId) && "px-2.5 pt-1"
          )}
        >
          <Bot className="h-3 w-3" />
          AI auto-reply
        </div>
      )}
      <div className={!isSticker && (message.media || message.pollId) ? "px-2.5 pb-1" : ""}>
        <MessageBody message={message} />
      </div>
      <div
        className={cn(
          "flex items-center gap-2 text-[10px]",
          isSticker ? "mt-1" : message.media || message.pollId ? "px-2.5 pb-1" : "mt-1",
          isOwn && !isSticker ? "justify-end text-primary-foreground/70" : "text-muted-foreground",
          isOwn && isSticker && "justify-end"
        )}
      >
        {message.isEncrypted && (
          <span title="End-to-end encrypted">
            <Lock className="h-3 w-3" />
          </span>
        )}
        {message.expiresAt && <SelfDestructBadge expiresAt={message.expiresAt} />}
        {message.editedAt && <span className="italic">edited</span>}
        <span>{formatTime(message.createdAt)}</span>
        {isOwn && (
          <button
            type="button"
            onClick={canShowReceipt ? () => setShowReceipt(true) : undefined}
            className={canShowReceipt ? "cursor-pointer" : "cursor-default"}
            aria-label={canShowReceipt ? "View message status" : undefined}
            disabled={!canShowReceipt}
          >
            <MessageStatusIcon message={{ ...message, status: shownStatus }} />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div
      onTouchStart={(e) => {
        const t = e.touches[0];
        swipeStart.current = t ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const from = swipeStart.current;
        const to = e.changedTouches[0];
        swipeStart.current = null;
        // A mostly horizontal swipe to the right replies.
        if (!from || !to || !onReply || !canReply || isDeleted) return;
        if (to.clientX - from.x > 60 && Math.abs(to.clientY - from.y) < 30) onReply(message);
      }} className={cn("group flex", isOwn ? "justify-end" : "justify-start")} data-message-id={message.id}>
      <div className={cn("flex max-w-[75%] flex-col gap-1", isOwn ? "items-end" : "items-start")}>
        {isDeleted ? (
          deletedBubble
        ) : onToggleReaction ? (
          <ReactionTrigger onPick={onToggleReaction} align={isOwn ? "end" : "start"}>
            {liveBubble}
          </ReactionTrigger>
        ) : (
          liveBubble
        )}

        {!isDeleted && reactions && reactions.length > 0 && onToggleReaction && (
          <ReactionPillRow reactions={reactions} onToggle={onToggleReaction} isOwn={isOwn} />
        )}

        {/* No actions on a tombstone — except opening its (still existing) thread. */}
        <div
          className={cn(
            "flex items-center gap-1 transition-opacity",
            message.replyCount && message.replyCount > 0
              ? "opacity-100"
              : "opacity-0 focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
          )}
        >
          {!isDeleted && onReply && canReply && (
            <button
              type="button"
              onClick={() => onReply(message)}
              className={ACTION_BUTTON_CLASSES}
              aria-label="Reply to message"
            >
              <CornerUpLeft className="h-3 w-3" />
              <span className={TOUCH_ICON_ONLY}>Reply</span>
            </button>
          )}

          {!isDeleted && onForward && canForward && (
            <button
              type="button"
              onClick={() => onForward(message)}
              className={ACTION_BUTTON_CLASSES}
              aria-label="Forward message"
            >
              <Forward className="h-3 w-3" />
              <span className={TOUCH_ICON_ONLY}>Forward</span>
            </button>
          )}

          {onOpenThread && (
            <button
              type="button"
              onClick={() => onOpenThread(message)}
              className={ACTION_BUTTON_CLASSES}
            >
              <MessageSquare className="h-3 w-3" />
              {message.replyCount && message.replyCount > 0 ? (
                `${message.replyCount} ${message.replyCount === 1 ? "reply" : "replies"}`
              ) : (
                <span className={TOUCH_ICON_ONLY}>Reply in thread</span>
              )}
            </button>
          )}

          {hasMenu && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  aria-label="More message actions"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align={isOwn ? "end" : "start"}>
                {canCopy && (
                  <DropdownMenuItem onSelect={() => void copyToClipboard(copyableText ?? "")}>
                    <Copy className="mr-2 h-4 w-4" />
                    Copy text
                  </DropdownMenuItem>
                )}
                {showEdit && (
                  <DropdownMenuItem onSelect={() => onEdit?.(message)}>
                    <Pencil className="mr-2 h-4 w-4" />
                    Edit
                  </DropdownMenuItem>
                )}
                {showHide && (
                  <DropdownMenuItem onSelect={() => onHide?.(message)}>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete for me
                  </DropdownMenuItem>
                )}
                {showDelete && (
                  <DropdownMenuItem
                    onSelect={() => onDelete?.(message)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete for everyone
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      {showReceipt && otherUser && (
        <ReadReceiptModal
          status={shownStatus}
          otherUsername={otherUser.username}
          otherAvatarColor={otherUser.avatarColor}
          onClose={() => setShowReceipt(false)}
        />
      )}
    </div>
  );
}
