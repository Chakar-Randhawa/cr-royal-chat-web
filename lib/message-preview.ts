import type { ChatMessage } from "@/lib/chat-types";

type PreviewSource = Pick<
  ChatMessage,
  "content" | "media" | "pollId" | "isEncrypted" | "decryptedContent" | "deletedAt"
>;

export const DELETED_MESSAGE_LABEL = "This message was deleted";

/** Stickers and GIFs are previewed by kind, never by their url. */
export const KIND_LABELS = { sticker: "🏷️ Sticker", gif: "🎞️ GIF" } as const;

function mediaLabel(mimeType: string): string {
  if (mimeType.startsWith("image/")) return "📷 Photo";
  if (mimeType.startsWith("video/")) return "🎥 Video";
  if (mimeType.startsWith("audio/")) return "🎤 Voice message";
  return "📎 File";
}

/** Collapses all whitespace (incl. newlines) and cuts to `maxLength` characters with an ellipsis. */
export function truncateText(text: string, maxLength: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= maxLength) return flat;
  return `${flat.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

/**
 * One-line, plain-text description of a message — used for the quote
 * shown inside a reply and for the "Replying to…" bar above the
 * composer. A deleted message never reveals anything, and an encrypted
 * message is only ever shown if this session already decrypted it.
 */
export function messageSnippet(message: PreviewSource, maxLength = 120): string {
  if (message.deletedAt) return `🚫 ${DELETED_MESSAGE_LABEL}`;

  if (message.isEncrypted) {
    return message.decryptedContent !== undefined
      ? truncateText(message.decryptedContent, maxLength)
      : "🔒 Encrypted message";
  }

  if (message.pollId) return "📊 Poll";

  if (message.media?.kind) return KIND_LABELS[message.media.kind];

  const text = truncateText(message.content, maxLength);
  if (message.media) {
    const label = mediaLabel(message.media.type);
    return text ? `${label} ${text}` : label;
  }
  return text;
}
