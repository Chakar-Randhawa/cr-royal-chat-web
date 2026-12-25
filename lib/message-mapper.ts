import type { ChatMessage, MessageMedia } from "@/lib/chat-types";
import type { Database, MediaMeta } from "@/types/database.types";

export type MessageRow = Database["public"]["Tables"]["messages"]["Row"];
export type MessageInsert = Database["public"]["Tables"]["messages"]["Insert"];

/** DB `media_meta` JSON → the shape the UI renders. */
export function metaToMedia(meta: MediaMeta): MessageMedia {
  return {
    url: meta.url,
    type: meta.type,
    size: meta.size,
    width: typeof meta.width === "number" ? meta.width : undefined,
    height: typeof meta.height === "number" ? meta.height : undefined,
    waveform: Array.isArray(meta.waveform) ? (meta.waveform as number[]) : undefined,
    durationSeconds: typeof meta.duration_seconds === "number" ? meta.duration_seconds : undefined,
    kind: meta.kind === "sticker" || meta.kind === "gif" ? meta.kind : undefined,
    alt: typeof meta.alt === "string" ? meta.alt : undefined,
  };
}

/**
 * UI media → DB `media_meta` JSON. Every field is carried, voice-note
 * waveform and duration included: the offline outbox and the forward
 * action used to rebuild this object by hand and silently dropped
 * those two. Undefined fields are omitted.
 */
export function mediaToMeta(media: MessageMedia): MediaMeta {
  const meta: MediaMeta = { url: media.url, type: media.type, size: media.size };
  if (media.width !== undefined) meta.width = media.width;
  if (media.height !== undefined) meta.height = media.height;
  if (media.waveform !== undefined) meta.waveform = media.waveform;
  if (media.durationSeconds !== undefined) meta.duration_seconds = media.durationSeconds;
  if (media.kind !== undefined) meta.kind = media.kind;
  if (media.alt !== undefined) meta.alt = media.alt;
  return meta;
}

/** A messages row (from a query, an RPC result or a Realtime payload) → ChatMessage. */
export function rowToChatMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    roomId: row.room_id,
    senderId: row.sender_id,
    content: row.content,
    status: row.read_status,
    ...(row.receipt_hidden ? { receiptHidden: true } : {}),
    createdAt: row.created_at,
    parentId: row.parent_id,
    media: row.media_meta ? metaToMedia(row.media_meta) : null,
    isEncrypted: row.is_encrypted,
    iv: row.iv,
    selfDestructSeconds: row.self_destruct_seconds,
    expiresAt: row.expires_at,
    isAiGenerated: row.is_ai_generated,
    pollId: row.poll_id,
    isForwarded: row.is_forwarded,
    // `?? null`: a Realtime payload from before the 0014 migration lacks these.
    replyToId: row.reply_to_id ?? null,
    editedAt: row.edited_at ?? null,
    deletedAt: row.deleted_at ?? null,
  };
}

export interface MessageInsertInput {
  roomId: string;
  senderId: string;
  /** Plaintext, or — when `encrypted` is set — ignored in favour of the ciphertext. */
  content: string;
  parentId?: string | null;
  replyToId?: string | null;
  encrypted?: { ciphertext: string; iv: string };
  selfDestructSeconds?: number;
  pollId?: string | null;
  media?: MessageMedia;
  isForwarded?: boolean;
}

/** The single place an outgoing messages row is assembled. */
export function buildMessageInsert(input: MessageInsertInput): MessageInsert {
  return {
    room_id: input.roomId,
    sender_id: input.senderId,
    content: input.encrypted ? input.encrypted.ciphertext : input.content,
    parent_id: input.parentId ?? null,
    reply_to_id: input.replyToId ?? null,
    is_encrypted: Boolean(input.encrypted),
    iv: input.encrypted?.iv ?? null,
    self_destruct_seconds: input.selfDestructSeconds ?? null,
    poll_id: input.pollId ?? null,
    media_meta: input.media ? mediaToMeta(input.media) : null,
    ...(input.isForwarded ? { is_forwarded: true } : {}),
  };
}

/**
 * Applies a server version of a message (a Realtime UPDATE payload or
 * the row an RPC returned) onto the copy held in React state.
 *
 * It is a MERGE, not a replacement: client-only fields (reply count,
 * optimistic/queue flags, the decrypted plaintext) must survive.
 * Two details matter for Secret Chat:
 *  - an unchanged ciphertext keeps its already-decrypted plaintext, so
 *    a read-receipt UPDATE never makes a message flicker back to
 *    "Decrypting…";
 *  - a CHANGED ciphertext (an edit) clears it so it is decrypted again —
 *    unless the caller just encrypted the edit itself and already
 *    knows the plaintext (`knownPlaintext`).
 */
export function mergeServerUpdate(
  local: ChatMessage,
  server: ChatMessage,
  knownPlaintext?: string
): ChatMessage {
  const merged: ChatMessage = {
    ...local,
    status: server.status,
    receiptHidden: server.receiptHidden,
    expiresAt: server.expiresAt,
    content: server.content,
    iv: server.iv,
    isEncrypted: server.isEncrypted,
    media: server.media,
    pollId: server.pollId,
    editedAt: server.editedAt,
    deletedAt: server.deletedAt,
  };

  if (server.deletedAt) {
    merged.decryptedContent = undefined;
    merged.decryptionFailed = false;
    return merged;
  }

  const ciphertextChanged = server.content !== local.content || server.iv !== local.iv;
  if (server.isEncrypted && ciphertextChanged) {
    merged.decryptedContent = knownPlaintext;
    merged.decryptionFailed = false;
  }
  return merged;
}
