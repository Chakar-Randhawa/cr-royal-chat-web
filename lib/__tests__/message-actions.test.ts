import { describe, expect, it } from "vitest";
import {
  canDeleteMessage,
  canEditMessage,
  canReplyToMessage,
  deleteErrorMessage,
  editableText,
  editErrorMessage,
  rpcErrorCode,
  storagePathFromPublicUrl,
} from "@/lib/message-actions";
import { MESSAGE_EDIT_WINDOW_MS } from "@/lib/chat-types";

const NOW = Date.parse("2026-06-01T12:00:00Z");
const SELF = "me";

function msg(overrides: Record<string, unknown> = {}) {
  return {
    senderId: SELF,
    createdAt: new Date(NOW - 60_000).toISOString(),
    deletedAt: null,
    pollId: null,
    isForwarded: false,
    isAiGenerated: false,
    isEncrypted: false,
    decryptedContent: undefined,
    media: null,
    parentId: null,
    isOptimistic: false,
    isQueuedOffline: false,
    failedToSend: false,
    ...overrides,
  } as Parameters<typeof canEditMessage>[0];
}

describe("canEditMessage", () => {
  it("allows editing your own fresh text message", () => {
    expect(canEditMessage(msg(), SELF, NOW)).toBe(true);
  });

  it("honours the window exactly: allowed at the limit, refused a millisecond later", () => {
    expect(canEditMessage(msg({ createdAt: new Date(NOW - MESSAGE_EDIT_WINDOW_MS).toISOString() }), SELF, NOW)).toBe(true);
    expect(canEditMessage(msg({ createdAt: new Date(NOW - MESSAGE_EDIT_WINDOW_MS - 1).toISOString() }), SELF, NOW)).toBe(false);
  });

  it.each([
    ["someone else's message", { senderId: "other" }],
    ["a deleted message", { deletedAt: "2026-06-01T11:59:00Z" }],
    ["a poll", { pollId: "p1" }],
    ["a forwarded message", { isForwarded: true }],
    ["an AI auto-reply", { isAiGenerated: true }],
    ["a voice note", { media: { url: "u", type: "audio/webm", size: 1 } }],
    ["a sticker", { media: { url: "/stickers/ok.svg", type: "image/svg+xml", size: 0, kind: "sticker" } }],
    ["a GIF", { media: { url: "https://media1.giphy.com/a.gif", type: "image/gif", size: 1, kind: "gif" } }],
    ["a message still sending", { isOptimistic: true }],
    ["a message waiting in the outbox", { isQueuedOffline: true }],
    ["a message that failed to send", { failedToSend: true }],
    ["an encrypted message that was not decrypted", { isEncrypted: true }],
  ])("refuses %s", (_label, overrides) => {
    expect(canEditMessage(msg(overrides), SELF, NOW)).toBe(false);
  });

  it("allows editing a decrypted encrypted message and an image caption", () => {
    expect(canEditMessage(msg({ isEncrypted: true, decryptedContent: "plain" }), SELF, NOW)).toBe(true);
    expect(canEditMessage(msg({ media: { url: "u", type: "image/png", size: 1 } }), SELF, NOW)).toBe(true);
  });
});

describe("canDeleteMessage", () => {
  it("only your own, persisted, not-yet-deleted messages", () => {
    expect(canDeleteMessage(msg(), SELF)).toBe(true);
    expect(canDeleteMessage(msg({ senderId: "other" }), SELF)).toBe(false);
    expect(canDeleteMessage(msg({ deletedAt: "x" }), SELF)).toBe(false);
    expect(canDeleteMessage(msg({ isOptimistic: true }), SELF)).toBe(false);
  });

  it("has no time limit", () => {
    expect(canDeleteMessage(msg({ createdAt: "2020-01-01T00:00:00Z" }), SELF)).toBe(true);
  });
});

describe("canReplyToMessage", () => {
  it("allows live top-level messages from anyone", () => {
    expect(canReplyToMessage(msg())).toBe(true);
    expect(canReplyToMessage(msg({ senderId: "other" }))).toBe(true);
  });
  it("refuses deleted messages, thread replies and unsent messages", () => {
    expect(canReplyToMessage(msg({ deletedAt: "x" }))).toBe(false);
    expect(canReplyToMessage(msg({ parentId: "root" }))).toBe(false);
    expect(canReplyToMessage(msg({ isOptimistic: true }))).toBe(false);
  });
});

describe("editableText", () => {
  it("uses plaintext for encrypted messages, content otherwise", () => {
    expect(editableText({ isEncrypted: true, decryptedContent: "plain", content: "Y2lwaGVy" })).toBe("plain");
    expect(editableText({ isEncrypted: false, decryptedContent: undefined, content: "text" })).toBe("text");
    expect(editableText({ isEncrypted: true, decryptedContent: undefined, content: "Y2lwaGVy" })).toBe("");
  });
});

describe("rpcErrorCode + messages", () => {
  it("extracts the code before any ': detail'", () => {
    expect(rpcErrorCode("edit_window_expired")).toBe("edit_window_expired");
    expect(rpcErrorCode("rate_limited: editing too fast, please slow down")).toBe("rate_limited");
    expect(rpcErrorCode("")).toBe("unknown");
    expect(rpcErrorCode(undefined)).toBe("unknown");
  });

  it("maps every server error to a human sentence, with a generic fallback", () => {
    for (const code of [
      "edit_window_expired",
      "message_deleted",
      "message_not_found",
      "not_editable",
      "blocked",
      "empty_content",
      "content_too_long",
      "rate_limited: slow down",
      "invalid_encrypted_edit",
    ]) {
      expect(editErrorMessage(code)).not.toMatch(/connection/);
    }
    expect(editErrorMessage("FetchError: Failed to fetch")).toMatch(/connection/);
    expect(editErrorMessage(undefined)).toMatch(/connection/);
    expect(deleteErrorMessage("message_not_found")).toMatch(/no longer exists/);
    expect(deleteErrorMessage("weird")).toMatch(/connection/);
  });
});

describe("storagePathFromPublicUrl", () => {
  const bucket = "chat-attachments";
  it("extracts the object path from a public url", () => {
    expect(storagePathFromPublicUrl(`https://x.supabase.co/storage/v1/object/public/${bucket}/user-1/abc.png`, bucket)).toBe(
      "user-1/abc.png"
    );
  });
  it("decodes percent-encoding and ignores a query string", () => {
    expect(
      storagePathFromPublicUrl(`https://x.supabase.co/storage/v1/object/public/${bucket}/user-1/a%20b.png?t=1`, bucket)
    ).toBe("user-1/a b.png");
  });
  it("rejects other buckets, traversal and malformed urls", () => {
    expect(storagePathFromPublicUrl("https://x/storage/v1/object/public/other/user-1/a.png", bucket)).toBeNull();
    expect(storagePathFromPublicUrl(`https://x/storage/v1/object/public/${bucket}/../secret.png`, bucket)).toBeNull();
    expect(storagePathFromPublicUrl(`https://x/storage/v1/object/public/${bucket}/a/%2e%2e/b.png`, bucket)).toBeNull();
    expect(storagePathFromPublicUrl(`https://x/storage/v1/object/public/${bucket}/`, bucket)).toBeNull();
    expect(storagePathFromPublicUrl(`https://x/storage/v1/object/public/${bucket}/a%E0%A4%A.png`, bucket)).toBeNull();
    expect(storagePathFromPublicUrl("not a url", bucket)).toBeNull();
  });
});
