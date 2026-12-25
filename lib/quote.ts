import type { ChatMessage } from "@/lib/chat-types";
import { messageSnippet } from "@/lib/message-preview";

export interface QuotePreview {
  /** Id of the quoted message — what "jump to original" scrolls to. */
  messageId: string;
  senderLabel: string;
  snippet: string;
  /** True when the original is gone (expired / not visible) and cannot be shown. */
  isUnavailable: boolean;
  isLoading: boolean;
  /** The quoted message was deleted by its sender. */
  isDeleted: boolean;
}

interface QuoteContext {
  selfUserId: string;
  selfName: string;
  otherName: string;
}

/**
 * Builds what a quote block displays.
 *
 * `original`: the quoted message if known, `null` if it was looked up
 * and does not exist (any more), `undefined` while it is still being
 * fetched.
 */
export function buildQuotePreview(
  replyToId: string,
  original: ChatMessage | null | undefined,
  context: QuoteContext
): QuotePreview {
  if (original === undefined) {
    return { messageId: replyToId, senderLabel: "", snippet: "", isUnavailable: false, isLoading: true, isDeleted: false };
  }

  if (original === null) {
    return {
      messageId: replyToId,
      senderLabel: "",
      snippet: "Original message unavailable",
      isUnavailable: true,
      isLoading: false,
      isDeleted: false,
    };
  }

  return {
    messageId: replyToId,
    senderLabel: original.senderId === context.selfUserId ? "You" : context.otherName,
    snippet: messageSnippet(original, 140),
    isUnavailable: false,
    isLoading: false,
    isDeleted: Boolean(original.deletedAt),
  };
}

/** Quoted ids referenced by `messages` that are neither loaded nor already looked up. */
export function missingQuoteIds(
  messages: ReadonlyArray<Pick<ChatMessage, "id" | "replyToId">>,
  looked: ReadonlySet<string>
): string[] {
  const loaded = new Set(messages.map((m) => m.id));
  const missing = new Set<string>();
  for (const message of messages) {
    const id = message.replyToId;
    if (id && !loaded.has(id) && !looked.has(id)) missing.add(id);
  }
  return Array.from(missing);
}
