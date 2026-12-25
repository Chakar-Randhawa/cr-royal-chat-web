import { describe, expect, it } from "vitest";
import { buildQuotePreview, missingQuoteIds } from "@/lib/quote";
import type { ChatMessage } from "@/lib/chat-types";

const ctx = { selfUserId: "me", selfName: "alice", otherName: "bob" };

function original(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "o1",
    roomId: "r",
    senderId: "bob-id",
    content: "the original text",
    status: "sent",
    createdAt: "2026-01-01T00:00:00Z",
    parentId: null,
    media: null,
    isEncrypted: false,
    iv: null,
    selfDestructSeconds: null,
    expiresAt: null,
    isAiGenerated: false,
    pollId: null,
    isForwarded: false,
    replyToId: null,
    editedAt: null,
    deletedAt: null,
    ...overrides,
  };
}

describe("buildQuotePreview", () => {
  it("labels the sender 'You' for own messages and by name otherwise", () => {
    expect(buildQuotePreview("o1", original({ senderId: "me" }), ctx).senderLabel).toBe("You");
    expect(buildQuotePreview("o1", original(), ctx).senderLabel).toBe("bob");
  });

  it("shows the CURRENT text (edits are reflected, not a stale copy)", () => {
    expect(buildQuotePreview("o1", original({ content: "edited text", editedAt: "x" }), ctx).snippet).toBe("edited text");
  });

  it("does not reveal a deleted original", () => {
    const q = buildQuotePreview("o1", original({ content: "", deletedAt: "x" }), ctx);
    expect(q.isDeleted).toBe(true);
    expect(q.snippet).toBe("🚫 This message was deleted");
  });

  it("reports an original that no longer exists", () => {
    const q = buildQuotePreview("o1", null, ctx);
    expect(q).toMatchObject({ isUnavailable: true, isLoading: false, snippet: "Original message unavailable" });
  });

  it("reports a quote that is still loading", () => {
    expect(buildQuotePreview("o1", undefined, ctx)).toMatchObject({ isLoading: true, isUnavailable: false });
  });
});

describe("missingQuoteIds", () => {
  const m = (id: string, replyToId: string | null) => ({ id, replyToId });

  it("lists quoted ids that are not loaded and not yet looked up, de-duplicated", () => {
    expect(missingQuoteIds([m("a", null), m("b", "x"), m("c", "x"), m("d", "y")], new Set())).toEqual(["x", "y"]);
  });
  it("skips quotes whose original is already in the loaded list", () => {
    expect(missingQuoteIds([m("a", null), m("b", "a")], new Set())).toEqual([]);
  });
  it("skips ids that were already looked up (found or not)", () => {
    expect(missingQuoteIds([m("b", "x")], new Set(["x"]))).toEqual([]);
  });
  it("handles no messages", () => {
    expect(missingQuoteIds([], new Set())).toEqual([]);
  });
});
