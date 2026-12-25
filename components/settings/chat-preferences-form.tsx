"use client";

import { Check } from "lucide-react";
import { SwitchRow } from "@/components/ui/switch-row";
import { useChatPreferences } from "@/hooks/use-chat-preferences";
import { TEXT_SIZES, TEXT_SIZE_LABELS, TEXT_SIZE_SCALE } from "@/lib/chat-preferences";
import { cn } from "@/lib/utils";

export function ChatPreferencesForm() {
  const [{ enterToSend, textSize }, update] = useChatPreferences();

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <SwitchRow
          label="Enter sends the message"
          description={
            enterToSend
              ? "Press Shift+Enter for a new line."
              : "Enter starts a new line; press Ctrl+Enter (⌘+Enter on Mac) to send."
          }
          checked={enterToSend}
          onCheckedChange={(next) => update({ enterToSend: next })}
        />
        <p className="px-1 text-xs text-muted-foreground">
          On a phone with an on-screen keyboard, turn this off to make Enter a new line.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Text size</h2>
        <div role="radiogroup" aria-label="Message text size" className="space-y-2">
          {TEXT_SIZES.map((size) => {
            const active = size === textSize;
            return (
              <button
                key={size}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => update({ textSize: size })}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-colors",
                  active ? "border-primary bg-secondary" : "border-border hover:bg-secondary"
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{TEXT_SIZE_LABELS[size]}</span>
                  <span className="mt-1 block text-muted-foreground" style={{ fontSize: `${0.875 * TEXT_SIZE_SCALE[size]}rem` }}>
                    Hello! This is how messages will look.
                  </span>
                </span>
                {active && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />}
              </button>
            );
          })}
        </div>
        <p className="px-1 text-xs text-muted-foreground">These settings apply to this device only.</p>
      </section>
    </div>
  );
}
