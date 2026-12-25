"use client";

import { useEffect } from "react";
import { useChatPreferences } from "@/hooks/use-chat-preferences";

/** Renders nothing: publishes the text-size preference as `data-chat-text-size` on <html> for the CSS. */
export function ChatPreferencesApplier() {
  const [{ textSize }] = useChatPreferences();

  useEffect(() => {
    document.documentElement.dataset.chatTextSize = textSize;
  }, [textSize]);

  return null;
}
