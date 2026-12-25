import { MESSAGE_EDIT_WINDOW_MS, type ChatMessage } from "@/lib/chat-types";

/**
 * Which actions the UI offers on a message. These are conveniences —
 * the database functions (edit_message / delete_message and the insert
 * validation trigger) enforce the real rules, so a stale or tampered
 * client can never do more than the server allows.
 */

type ActionSubject = Pick<
  ChatMessage,
  | "senderId"
  | "createdAt"
  | "deletedAt"
  | "pollId"
  | "isForwarded"
  | "isAiGenerated"
  | "isEncrypted"
  | "decryptedContent"
  | "media"
  | "parentId"
  | "isOptimistic"
  | "isQueuedOffline"
  | "failedToSend"
>;

/** A message that has reached the server (has its real id) and isn't mid-send. */
function isPersisted(message: ActionSubject): boolean {
  return !message.isOptimistic && !message.isQueuedOffline && !message.failedToSend;
}

export function canEditMessage(
  message: ActionSubject,
  selfUserId: string,
  now: number = Date.now()
): boolean {
  if (message.senderId !== selfUserId) return false;
  if (!isPersisted(message)) return false;
  if (message.deletedAt) return false;
  if (message.pollId || message.isForwarded || message.isAiGenerated) return false;
  // Voice notes, stickers and GIFs have no text to edit.
  if (message.media?.type.startsWith("audio/") || message.media?.kind) return false;
  // Editing an encrypted message needs its plaintext to start from.
  if (message.isEncrypted && message.decryptedContent === undefined) return false;

  const age = now - new Date(message.createdAt).getTime();
  return age <= MESSAGE_EDIT_WINDOW_MS;
}

export function canDeleteMessage(message: ActionSubject, selfUserId: string): boolean {
  return message.senderId === selfUserId && isPersisted(message) && !message.deletedAt;
}

/** Quotes point at live, top-level messages only (the server enforces the same). */
export function canReplyToMessage(message: ActionSubject): boolean {
  return isPersisted(message) && !message.deletedAt && !message.parentId;
}

/** The text a user starts from when editing (plaintext for Secret Chat messages). */
export function editableText(message: Pick<ChatMessage, "isEncrypted" | "decryptedContent" | "content">): string {
  return message.isEncrypted ? message.decryptedContent ?? "" : message.content;
}

/** The server raises plain error codes (optionally "code: detail"); extract the code. */
export function rpcErrorCode(message: string | undefined | null): string {
  if (!message) return "unknown";
  const head = message.split(":")[0] ?? "";
  return head.trim() || "unknown";
}

const EDIT_ERRORS: Record<string, string> = {
  edit_window_expired: "Messages can only be edited within 15 minutes of sending.",
  message_deleted: "This message was already deleted.",
  message_not_found: "That message no longer exists.",
  not_editable: "This message can’t be edited.",
  blocked: "You can’t edit messages in a conversation with a blocked user.",
  empty_content: "A message can’t be empty. Delete it instead.",
  content_too_long: "That message is too long.",
  rate_limited: "You’re editing too fast. Wait a moment and try again.",
  invalid_encrypted_edit: "Couldn’t re-encrypt the edit. Check Secret Mode and try again.",
};

const DELETE_ERRORS: Record<string, string> = {
  message_not_found: "That message no longer exists.",
};

export function editErrorMessage(rawMessage: string | undefined | null): string {
  return EDIT_ERRORS[rpcErrorCode(rawMessage)] ?? "Couldn’t save your edit. Check your connection and try again.";
}

export function deleteErrorMessage(rawMessage: string | undefined | null): string {
  return DELETE_ERRORS[rpcErrorCode(rawMessage)] ?? "Couldn’t delete the message. Check your connection and try again.";
}

/**
 * The object path inside `bucket` for a Supabase Storage PUBLIC url, or
 * null if the url does not point into that bucket (or looks unsafe).
 */
export function storagePathFromPublicUrl(url: string, bucket: string): string | null {
  const marker = `/storage/v1/object/public/${bucket}/`;
  const index = url.indexOf(marker);
  if (index === -1) return null;

  const rawPath = url.slice(index + marker.length).split(/[?#]/)[0] ?? "";
  let path: string;
  try {
    path = decodeURIComponent(rawPath);
  } catch {
    return null;
  }

  if (path === "" || path.startsWith("/") || path.split("/").some((part) => part === ".." || part === "")) {
    return null;
  }
  return path;
}
