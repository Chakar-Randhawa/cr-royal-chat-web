import { describe, expect, it } from "vitest";
import {
  DEFAULT_CHAT_PREFERENCES,
  TEXT_SIZES,
  TEXT_SIZE_SCALE,
  parseChatPreferences,
  serializeChatPreferences,
  shouldSendOnKey,
  type SendKeyEvent,
} from "@/lib/chat-preferences";

const key = (overrides: Partial<SendKeyEvent> = {}): SendKeyEvent => ({
  key: "Enter", shiftKey: false, ctrlKey: false, metaKey: false, isComposing: false, ...overrides,
});

describe("parseChatPreferences", () => {
  it("falls back to the defaults for missing or corrupt input", () => {
    for (const raw of [null, undefined, "", "{not json", "null", "5", '"x"', "[]", "true"]) {
      expect(parseChatPreferences(raw)).toEqual(DEFAULT_CHAT_PREFERENCES);
    }
  });

  it("round-trips valid preferences", () => {
    const prefs = { enterToSend: false, textSize: "large" as const };
    expect(parseChatPreferences(serializeChatPreferences(prefs))).toEqual(prefs);
  });

  it("repairs each field independently", () => {
    expect(parseChatPreferences('{"enterToSend":"yes","textSize":"large"}')).toEqual({ enterToSend: true, textSize: "large" });
    expect(parseChatPreferences('{"enterToSend":false,"textSize":"gigantic"}')).toEqual({ enterToSend: false, textSize: "default" });
  });

  it("ignores unknown keys", () => {
    expect(parseChatPreferences('{"enterToSend":false,"textSize":"small","evil":1}')).toEqual({ enterToSend: false, textSize: "small" });
  });
});

describe("text sizes", () => {
  it("has a scale for every size, ordered small < default < large, default being 1", () => {
    for (const size of TEXT_SIZES) expect(TEXT_SIZE_SCALE[size]).toBeGreaterThan(0);
    expect(TEXT_SIZE_SCALE.small).toBeLessThan(TEXT_SIZE_SCALE.default);
    expect(TEXT_SIZE_SCALE.default).toBeLessThan(TEXT_SIZE_SCALE.large);
    expect(TEXT_SIZE_SCALE.default).toBe(1);
  });
});

describe("shouldSendOnKey", () => {
  describe("Enter sends (default)", () => {
    it("plain Enter sends", () => expect(shouldSendOnKey(key(), true)).toBe(true));
    it("Shift+Enter makes a new line", () => expect(shouldSendOnKey(key({ shiftKey: true }), true)).toBe(false));
    it("Ctrl/⌘+Enter also sends", () => {
      expect(shouldSendOnKey(key({ ctrlKey: true }), true)).toBe(true);
      expect(shouldSendOnKey(key({ metaKey: true }), true)).toBe(true);
    });
  });

  describe("Enter makes a new line", () => {
    it("plain Enter does not send", () => expect(shouldSendOnKey(key(), false)).toBe(false));
    it("Shift+Enter does not send", () => expect(shouldSendOnKey(key({ shiftKey: true }), false)).toBe(false));
    it("Ctrl/⌘+Enter sends", () => {
      expect(shouldSendOnKey(key({ ctrlKey: true }), false)).toBe(true);
      expect(shouldSendOnKey(key({ metaKey: true }), false)).toBe(true);
    });
  });

  it("never sends while an input method is composing", () => {
    expect(shouldSendOnKey(key({ isComposing: true }), true)).toBe(false);
    expect(shouldSendOnKey(key({ isComposing: true, ctrlKey: true }), false)).toBe(false);
  });

  it("only Enter can send", () => {
    for (const k of ["a", " ", "Tab", "Escape", "NumpadEnter"]) {
      expect(shouldSendOnKey(key({ key: k }), true)).toBe(false);
      expect(shouldSendOnKey(key({ key: k, ctrlKey: true }), false)).toBe(false);
    }
  });
});
