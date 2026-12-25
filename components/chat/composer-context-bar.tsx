"use client";

import { CornerUpLeft, Pencil, X } from "lucide-react";

interface ComposerContextBarProps {
  mode: "reply" | "edit";
  /** Reply: who is being replied to. Edit: unused. */
  label?: string;
  /** Reply: the quoted text. Edit: the original text being replaced. */
  snippet: string;
  onCancel: () => void;
}

/** The strip above the text box while replying to, or editing, a message. */
export function ComposerContextBar({ mode, label, snippet, onCancel }: ComposerContextBarProps) {
  const Icon = mode === "reply" ? CornerUpLeft : Pencil;
  const title = mode === "reply" ? `Replying to ${label ?? "message"}` : "Editing message";

  return (
    <div className="mx-3 mb-2 flex items-start gap-2 rounded-lg border-l-4 border-primary bg-secondary px-3 py-2">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-primary">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{snippet}</p>
      </div>
      <button
        type="button"
        onClick={onCancel}
        aria-label={mode === "reply" ? "Cancel reply" : "Cancel editing"}
        className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-card hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
