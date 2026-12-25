import { describe, expect, it } from "vitest";
import { mapRoomListRows, previewText, type RoomListRow } from "@/lib/room-list";

const SELF = "self-id";

function row(overrides: Partial<RoomListRow> = {}): RoomListRow {
  return {
    room_id: "room-1",
    other_user_id: "other-id",
    other_username: "bob",
    other_avatar_color: "#7C3AED",
    other_status: "online",
    last_content: "hello",
    last_created_at: "2026-01-01T10:00:00Z",
    last_sender_id: "other-id",
    last_read_status: "sent",
    last_has_media: false,
    last_is_encrypted: false,
    last_is_deleted: false,
    last_has_poll: false,
    last_media_kind: null,
    ...overrides,
  };
}

describe("previewText", () => {
  it("shows the content of a plain message", () => {
    expect(previewText(row())).toBe("hello");
  });
  it("never previews an encrypted message, even if content is present", () => {
    expect(previewText(row({ last_is_encrypted: true, last_content: "ciphertext" }))).toBe(
      "🔒 Encrypted message"
    );
  });
  it("uses a placeholder for attachment-only messages", () => {
    expect(previewText(row({ last_content: "", last_has_media: true }))).toBe("📎 Attachment");
    expect(previewText(row({ last_content: null, last_has_media: true }))).toBe("📎 Attachment");
  });
  it("shows a neutral label for a deleted message, whatever else the row says", () => {
    expect(previewText(row({ last_is_deleted: true, last_content: "", last_has_media: true }))).toBe(
      "🚫 This message was deleted"
    );
    // Even a (stale) encrypted flag or content must never win over deletion.
    expect(previewText(row({ last_is_deleted: true, last_is_encrypted: true, last_content: "x" }))).toBe(
      "🚫 This message was deleted"
    );
  });
  it("labels stickers and GIFs by kind, not as a generic attachment", () => {
    expect(previewText(row({ last_content: "", last_has_media: true, last_media_kind: "sticker" }))).toBe("🏷️ Sticker");
    expect(previewText(row({ last_content: "", last_has_media: true, last_media_kind: "gif" }))).toBe("🎞️ GIF");
    // A deleted sticker must not keep advertising itself.
    expect(previewText(row({ last_is_deleted: true, last_media_kind: "sticker" }))).toBe("🚫 This message was deleted");
  });
  it("labels poll messages", () => {
    expect(previewText(row({ last_has_poll: true, last_content: "" }))).toBe("📊 Poll");
  });
  it("is empty for an empty message without media", () => {
    expect(previewText(row({ last_content: "", last_has_media: false }))).toBe("");
  });
});

describe("mapRoomListRows", () => {
  it("maps the other user's profile", () => {
    const [item] = mapRoomListRows([row()], SELF);
    expect(item?.roomId).toBe("room-1");
    expect(item?.otherUser).toEqual({
      id: "other-id",
      username: "bob",
      avatarColor: "#7C3AED",
      status: "online",
    });
  });

  it("marks a message from the other person that is not read as unread", () => {
    const [item] = mapRoomListRows([row({ last_read_status: "delivered" })], SELF);
    expect(item?.lastMessage).toMatchObject({ isOwn: false, isUnread: true });
  });

  it("does not mark read or own messages as unread", () => {
    const [read] = mapRoomListRows([row({ last_read_status: "read" })], SELF);
    expect(read?.lastMessage?.isUnread).toBe(false);
    const [own] = mapRoomListRows([row({ last_sender_id: SELF, last_read_status: "sent" })], SELF);
    expect(own?.lastMessage).toMatchObject({ isOwn: true, isUnread: false });
  });

  it("gives rooms without any visible message a null lastMessage", () => {
    const [item] = mapRoomListRows(
      [row({ last_created_at: null, last_content: null, last_sender_id: null, last_read_status: null })],
      SELF
    );
    expect(item?.lastMessage).toBeNull();
  });

  it("falls back to offline for an unknown presence value", () => {
    const [item] = mapRoomListRows([row({ other_status: "invisible-mode" })], SELF);
    expect(item?.otherUser.status).toBe("offline");
  });

  it("preserves the order given by the server", () => {
    const items = mapRoomListRows(
      [row({ room_id: "b" }), row({ room_id: "a" }), row({ room_id: "c" })],
      SELF
    );
    expect(items.map((i) => i.roomId)).toEqual(["b", "a", "c"]);
  });

  it("handles an empty list", () => {
    expect(mapRoomListRows([], SELF)).toEqual([]);
  });
});
