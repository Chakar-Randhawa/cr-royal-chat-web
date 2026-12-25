import { describe, expect, it } from "vitest";
import { buildMessageInsert, mediaToMeta, metaToMedia, rowToChatMessage, type MessageRow } from "@/lib/message-mapper";

function row(overrides: Partial<MessageRow> = {}): MessageRow {
  return {
    id: "m1",
    room_id: "r1",
    sender_id: "u1",
    content: "hi",
    read_status: "sent",
    parent_id: null,
    media_meta: null,
    is_encrypted: false,
    iv: null,
    self_destruct_seconds: null,
    expires_at: null,
    is_ai_generated: false,
    poll_id: null,
    is_forwarded: false,
    reply_to_id: null,
    edited_at: null,
    deleted_at: null,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("rowToChatMessage", () => {
  it("maps the new quote / edit / delete fields", () => {
    const m = rowToChatMessage(
      row({ reply_to_id: "q1", edited_at: "2026-01-01T00:05:00Z", deleted_at: "2026-01-01T00:06:00Z" })
    );
    expect(m).toMatchObject({
      replyToId: "q1",
      editedAt: "2026-01-01T00:05:00Z",
      deletedAt: "2026-01-01T00:06:00Z",
    });
  });

  it("tolerates a Realtime payload from before the migration (fields missing)", () => {
    const legacy = row() as Partial<MessageRow>;
    delete legacy.reply_to_id;
    delete legacy.edited_at;
    delete legacy.deleted_at;
    const m = rowToChatMessage(legacy as MessageRow);
    expect(m.replyToId).toBeNull();
    expect(m.editedAt).toBeNull();
    expect(m.deletedAt).toBeNull();
  });

  it("maps media including voice-note waveform and duration", () => {
    const m = rowToChatMessage(
      row({ media_meta: { url: "u", type: "audio/webm", size: 5, waveform: [0.1, 0.9], duration_seconds: 3 } })
    );
    expect(m.media).toMatchObject({ url: "u", type: "audio/webm", size: 5, waveform: [0.1, 0.9], durationSeconds: 3 });
  });
});

describe("mediaToMeta / metaToMedia", () => {
  it("round-trips every field (the offline outbox used to drop waveform and duration)", () => {
    const media = { url: "u", type: "audio/webm", size: 9, width: 1, height: 2, waveform: [0.5], durationSeconds: 7 };
    expect(metaToMedia(mediaToMeta(media))).toEqual(media);
  });

  it("omits undefined fields rather than writing nulls", () => {
    expect(mediaToMeta({ url: "u", type: "image/png", size: 1 })).toEqual({ url: "u", type: "image/png", size: 1 });
  });
});

describe("buildMessageInsert", () => {
  const base = { roomId: "r1", senderId: "u1", content: "hello" };

  it("builds a plain message with safe defaults", () => {
    expect(buildMessageInsert(base)).toEqual({
      room_id: "r1",
      sender_id: "u1",
      content: "hello",
      parent_id: null,
      reply_to_id: null,
      is_encrypted: false,
      iv: null,
      self_destruct_seconds: null,
      poll_id: null,
      media_meta: null,
    });
  });

  it("carries the quoted message id", () => {
    expect(buildMessageInsert({ ...base, replyToId: "q1" }).reply_to_id).toBe("q1");
  });

  it("stores ciphertext and IV — never the plaintext — for encrypted messages", () => {
    const insert = buildMessageInsert({ ...base, content: "secret plaintext", encrypted: { ciphertext: "Y2lwaGVy", iv: "aXY=" } });
    expect(insert).toMatchObject({ content: "Y2lwaGVy", iv: "aXY=", is_encrypted: true });
    expect(JSON.stringify(insert)).not.toContain("secret plaintext");
  });

  it("marks forwards and keeps the full media meta", () => {
    const insert = buildMessageInsert({
      ...base,
      isForwarded: true,
      media: { url: "u", type: "audio/webm", size: 1, waveform: [1], durationSeconds: 2 },
    });
    expect(insert.is_forwarded).toBe(true);
    expect(insert.media_meta).toMatchObject({ waveform: [1], duration_seconds: 2 });
  });

  it("never sets edited_at / deleted_at (the server discards them anyway)", () => {
    const insert = buildMessageInsert({ ...base, replyToId: "q" }) as Record<string, unknown>;
    expect("edited_at" in insert).toBe(false);
    expect("deleted_at" in insert).toBe(false);
  });
});

import { mergeServerUpdate } from "@/lib/message-mapper";
import type { ChatMessage } from "@/lib/chat-types";

function chat(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "m1", roomId: "r1", senderId: "u1", content: "hello", status: "sent", createdAt: "2026-01-01T00:00:00Z",
    parentId: null, media: null, isEncrypted: false, iv: null, selfDestructSeconds: null, expiresAt: null,
    isAiGenerated: false, pollId: null, isForwarded: false, replyToId: null, editedAt: null, deletedAt: null,
    ...overrides,
  };
}

describe("mergeServerUpdate", () => {
  it("applies an edit and keeps client-only fields", () => {
    const local = chat({ replyCount: 3, isOptimistic: false });
    const out = mergeServerUpdate(local, chat({ content: "hello edited", editedAt: "2026-01-01T00:01:00Z" }));
    expect(out).toMatchObject({ content: "hello edited", editedAt: "2026-01-01T00:01:00Z", replyCount: 3 });
  });

  it("a read-receipt update keeps the decrypted plaintext (no flicker back to 'Decrypting…')", () => {
    const local = chat({ isEncrypted: true, content: "Y2lwaGVy", iv: "aXY=", decryptedContent: "secret" });
    const out = mergeServerUpdate(local, chat({ isEncrypted: true, content: "Y2lwaGVy", iv: "aXY=", status: "read" }));
    expect(out.status).toBe("read");
    expect(out.decryptedContent).toBe("secret");
  });

  it("an edited ciphertext clears the stale plaintext so it is decrypted again", () => {
    const local = chat({ isEncrypted: true, content: "b2xk", iv: "aXYx", decryptedContent: "old plaintext", decryptionFailed: true });
    const out = mergeServerUpdate(local, chat({ isEncrypted: true, content: "bmV3", iv: "aXYy", editedAt: "t" }));
    expect(out.decryptedContent).toBeUndefined();
    expect(out.decryptionFailed).toBe(false);
  });

  it("uses the plaintext the editor already knows instead of re-decrypting its own edit", () => {
    const local = chat({ isEncrypted: true, content: "b2xk", iv: "aXYx", decryptedContent: "old" });
    const out = mergeServerUpdate(local, chat({ isEncrypted: true, content: "bmV3", iv: "aXYy" }), "new plaintext");
    expect(out.decryptedContent).toBe("new plaintext");
  });

  it("a deletion wipes everything that could still show the old content", () => {
    const local = chat({
      isEncrypted: true, content: "Y2lwaGVy", iv: "aXY=", decryptedContent: "secret",
      media: { url: "u", type: "image/png", size: 1 }, pollId: "p1",
    });
    const out = mergeServerUpdate(local, chat({ content: "", deletedAt: "2026-01-01T00:02:00Z" }));
    expect(out).toMatchObject({ content: "", media: null, pollId: null, isEncrypted: false, iv: null });
    expect(out.decryptedContent).toBeUndefined();
    expect(out.deletedAt).toBe("2026-01-01T00:02:00Z");
  });

  it("never rewrites identity fields", () => {
    const out = mergeServerUpdate(chat(), chat({ senderId: "attacker", createdAt: "1999-01-01T00:00:00Z", id: "other" }));
    expect(out).toMatchObject({ id: "m1", senderId: "u1", createdAt: "2026-01-01T00:00:00Z" });
  });
});

describe("sticker / GIF media", () => {
  it("round-trips kind and alt through the database json", () => {
    const media = { url: "/stickers/lol.svg", type: "image/svg+xml", size: 0, width: 512, height: 512, kind: "sticker" as const, alt: "LOL" };
    expect(metaToMedia(mediaToMeta(media))).toEqual(media);
  });

  it("omits kind and alt for ordinary attachments", () => {
    const meta = mediaToMeta({ url: "u", type: "image/png", size: 1 });
    expect("kind" in meta).toBe(false);
    expect("alt" in meta).toBe(false);
  });

  it("ignores an unknown kind coming from the database", () => {
    expect(metaToMedia({ url: "u", type: "image/png", size: 1, kind: "video" } as never).kind).toBeUndefined();
  });

  it("carries a sticker into an insert row untouched", () => {
    const insert = buildMessageInsert({
      roomId: "r", senderId: "u", content: "",
      media: { url: "/stickers/ok.svg", type: "image/svg+xml", size: 0, kind: "sticker", alt: "OK" },
    });
    expect(insert.media_meta).toMatchObject({ url: "/stickers/ok.svg", kind: "sticker", alt: "OK" });
  });
});
