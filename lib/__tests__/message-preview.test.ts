import { describe, expect, it } from "vitest";
import { messageSnippet, truncateText } from "@/lib/message-preview";

const base = { content: "", media: null, pollId: null, isEncrypted: false, decryptedContent: undefined, deletedAt: null };

describe("truncateText", () => {
  it("collapses whitespace and newlines", () => {
    expect(truncateText("a\n\n  b\tc", 50)).toBe("a b c");
  });
  it("cuts at the limit with an ellipsis, never exceeding it", () => {
    const out = truncateText("x".repeat(200), 10);
    expect(out).toHaveLength(10);
    expect(out.endsWith("…")).toBe(true);
  });
  it("leaves short text alone (exactly at the limit too)", () => {
    expect(truncateText("12345", 5)).toBe("12345");
  });
});

describe("messageSnippet", () => {
  it("shows plain text", () => {
    expect(messageSnippet({ ...base, content: "hello  world" })).toBe("hello world");
  });

  it("never reveals anything about a deleted message", () => {
    expect(
      messageSnippet({ ...base, content: "secret", deletedAt: "2026-01-01T00:00:00Z", media: { url: "u", type: "image/png", size: 1 } })
    ).toBe("🚫 This message was deleted");
  });

  it("hides encrypted text unless this session decrypted it", () => {
    expect(messageSnippet({ ...base, isEncrypted: true, content: "Y2lwaGVy" })).toBe("🔒 Encrypted message");
    expect(messageSnippet({ ...base, isEncrypted: true, content: "Y2lwaGVy", decryptedContent: "the plaintext" })).toBe(
      "the plaintext"
    );
  });

  it.each([
    ["image/png", "📷 Photo"],
    ["video/mp4", "🎥 Video"],
    ["audio/webm", "🎤 Voice message"],
    ["application/pdf", "📎 File"],
  ])("labels %s attachments", (type, label) => {
    expect(messageSnippet({ ...base, media: { url: "u", type, size: 1 } })).toBe(label);
  });

  it("appends a caption to the attachment label", () => {
    expect(messageSnippet({ ...base, content: "look!", media: { url: "u", type: "image/png", size: 1 } })).toBe("📷 Photo look!");
  });

  it("describes stickers and GIFs by kind and never shows their url or caption", () => {
    const sticker = { url: "/stickers/ok.svg", type: "image/svg+xml", size: 0, kind: "sticker" as const };
    const gif = { url: "https://media1.giphy.com/a.gif", type: "image/gif", size: 1, kind: "gif" as const };
    expect(messageSnippet({ ...base, media: sticker })).toBe("🏷️ Sticker");
    expect(messageSnippet({ ...base, media: gif, content: "ignored" })).toBe("🎞️ GIF");
  });

  it("labels polls", () => {
    expect(messageSnippet({ ...base, pollId: "p1" })).toBe("📊 Poll");
  });

  it("truncates long messages", () => {
    expect(messageSnippet({ ...base, content: "y".repeat(500) }, 20)).toHaveLength(20);
  });
});
