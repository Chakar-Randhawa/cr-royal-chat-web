/**
 * Per-device chat preferences (Settings → Chat). Stored in localStorage like
 * the theme: they describe how THIS device behaves, not private account
 * data, so they are deliberately kept across a logout.
 */
export type TextSize = "small" | "default" | "large";

export interface ChatPreferences {
  /** True: Enter sends, Shift+Enter starts a new line. False: Enter starts a new line, Ctrl/⌘+Enter sends. */
  enterToSend: boolean;
  textSize: TextSize;
}

export const TEXT_SIZES: readonly TextSize[] = ["small", "default", "large"];

export const DEFAULT_CHAT_PREFERENCES: ChatPreferences = { enterToSend: true, textSize: "default" };

export const CHAT_PREFERENCES_KEY = "cr-royal-chat-prefs";

/** Multiplier applied to message text (see `.chat-text` in globals.css). */
export const TEXT_SIZE_SCALE: Record<TextSize, number> = { small: 0.9, default: 1, large: 1.2 };

export const TEXT_SIZE_LABELS: Record<TextSize, string> = { small: "Small", default: "Default", large: "Large" };

/** Reads whatever is stored, tolerating a missing, corrupt or tampered value field by field. */
export function parseChatPreferences(raw: string | null | undefined): ChatPreferences {
  if (!raw) return DEFAULT_CHAT_PREFERENCES;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_CHAT_PREFERENCES;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return DEFAULT_CHAT_PREFERENCES;

  const { enterToSend, textSize } = parsed as Record<string, unknown>;
  return {
    enterToSend: typeof enterToSend === "boolean" ? enterToSend : DEFAULT_CHAT_PREFERENCES.enterToSend,
    textSize: (TEXT_SIZES as readonly unknown[]).includes(textSize) ? (textSize as TextSize) : DEFAULT_CHAT_PREFERENCES.textSize,
  };
}

export function serializeChatPreferences(preferences: ChatPreferences): string {
  return JSON.stringify(preferences);
}

export interface SendKeyEvent {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  /** True while an input method (Urdu, Chinese, Japanese …) is composing text. */
  isComposing?: boolean;
}

/**
 * Does this key press send the message?
 *
 * Enter that confirms an IME candidate must never send: it belongs to the
 * input method, and sending then would post half-typed text.
 */
export function shouldSendOnKey(event: SendKeyEvent, enterToSend: boolean): boolean {
  if (event.key !== "Enter" || event.isComposing) return false;
  const hasModifier = event.ctrlKey || event.metaKey;
  return enterToSend ? !event.shiftKey : hasModifier;
}
