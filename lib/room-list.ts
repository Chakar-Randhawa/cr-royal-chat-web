import type { PresenceStatus } from "@/lib/chat-types";
import { KIND_LABELS } from "@/lib/message-preview";

export interface RoomListItemData {
  roomId: string;
  otherUser: {
    id: string;
    username: string;
    avatarColor: string;
    status: PresenceStatus;
  };
  lastMessage: {
    content: string;
    createdAt: string;
    isUnread: boolean;
    isOwn: boolean;
  } | null;
}

/** One row of the `get_my_room_list` RPC (see migration 0013). */
export interface RoomListRow {
  room_id: string;
  other_user_id: string;
  other_username: string;
  other_avatar_color: string;
  other_status: string;
  last_content: string | null;
  last_created_at: string | null;
  last_sender_id: string | null;
  last_read_status: string | null;
  last_has_media: boolean;
  last_is_encrypted: boolean;
  last_is_deleted: boolean;
  last_has_poll: boolean;
  /** "sticker" | "gif" for those messages, null for everything else. */
  last_media_kind: string | null;
}

const PRESENCE_STATUSES: readonly PresenceStatus[] = ["online", "offline", "away"];

function toPresenceStatus(value: string): PresenceStatus {
  return (PRESENCE_STATUSES as readonly string[]).includes(value)
    ? (value as PresenceStatus)
    : "offline";
}

/**
 * Preview text for a room's newest message. A deleted message shows a
 * neutral label (its content is already wiped server-side), encrypted
 * messages are never previewed (the server cannot read them and neither
 * should the list), and attachment-only or poll messages get a
 * placeholder.
 */
export function previewText(
  row: Pick<
    RoomListRow,
    "last_content" | "last_has_media" | "last_is_encrypted" | "last_is_deleted" | "last_has_poll" | "last_media_kind"
  >
): string {
  if (row.last_is_deleted) return "🚫 This message was deleted";
  if (row.last_is_encrypted) return "🔒 Encrypted message";
  if (row.last_has_poll) return "📊 Poll";
  if (row.last_media_kind === "sticker") return KIND_LABELS.sticker;
  if (row.last_media_kind === "gif") return KIND_LABELS.gif;
  if (row.last_content) return row.last_content;
  return row.last_has_media ? "📎 Attachment" : "";
}

/** Maps RPC rows to the shape the chat list renders. Order is preserved. */
export function mapRoomListRows(rows: readonly RoomListRow[], selfUserId: string): RoomListItemData[] {
  return rows.map((row) => ({
    roomId: row.room_id,
    otherUser: {
      id: row.other_user_id,
      username: row.other_username,
      avatarColor: row.other_avatar_color,
      status: toPresenceStatus(row.other_status),
    },
    lastMessage:
      row.last_created_at === null
        ? null
        : {
            content: previewText(row),
            createdAt: row.last_created_at,
            isOwn: row.last_sender_id === selfUserId,
            isUnread: row.last_sender_id !== selfUserId && row.last_read_status !== "read",
          },
  }));
}
