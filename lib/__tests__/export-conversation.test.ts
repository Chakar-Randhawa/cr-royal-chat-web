import { describe, expect, it } from "vitest";
import { buildConversationMarkdown, type ExportableMessage } from "@/lib/export-conversation";

function m(overrides: Partial<ExportableMessage> = {}): ExportableMessage {
  return {
    id: "m1", roomId: "r", senderId: "u", senderUsername: "alice", content: "hello", status: "sent",
    createdAt: "2026-01-01T10:00:00Z", parentId: null, media: null, isEncrypted: false, iv: null,
    selfDestructSeconds: null, expiresAt: null, isAiGenerated: false, pollId: null, isForwarded: false,
    replyToId: null, editedAt: null, deletedAt: null,
    ...overrides,
  } as ExportableMessage;
}
const md = (...messages: ExportableMessage[]) => buildConversationMarkdown(messages, "bob");

describe("buildConversationMarkdown", () => {
  it("includes plain text", () => {
    expect(md(m())).toContain("hello");
  });

  it("marks edited messages", () => {
    expect(md(m({ editedAt: "2026-01-01T10:01:00Z" }))).toContain("_(edited)_");
  });

  it("never exports what a deleted message used to say", () => {
    const out = md(m({ content: "secret words", deletedAt: "2026-01-01T10:02:00Z", editedAt: "2026-01-01T10:01:00Z" }));
    expect(out).toContain("_[This message was deleted]_");
    expect(out).not.toContain("secret words");
    expect(out).not.toContain("(edited)");
  });

  it("describes a sticker by name, not by its relative url", () => {
    const out = md(m({ content: "", media: { url: "/stickers/lol.svg", type: "image/svg+xml", size: 0, kind: "sticker", alt: "LOL" } }));
    expect(out).toContain("_[Sticker: LOL]_");
    expect(out).not.toContain("/stickers/");
  });

  it("exports a GIF with its title and link", () => {
    const out = md(m({ content: "", media: { url: "https://media1.giphy.com/a.gif", type: "image/gif", size: 1, kind: "gif", alt: "dance" } }));
    expect(out).toContain("_[GIF: dance]_ https://media1.giphy.com/a.gif");
  });

  it("still exports ordinary attachments with their link and caption", () => {
    const out = md(m({ content: "look", media: { url: "https://x/storage/v1/object/public/chat-attachments/u/a.png", type: "image/png", size: 1 } }));
    expect(out).toContain("look");
    expect(out).toContain("[Attachment: https://x/storage/v1/object/public/chat-attachments/u/a.png]");
  });

  it("does not reveal encrypted content that was not decrypted", () => {
    const out = md(m({ isEncrypted: true, content: "Y2lwaGVy" }));
    expect(out).toContain("Encrypted message");
    expect(out).not.toContain("Y2lwaGVy");
  });
});
