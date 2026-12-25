"use client";

import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { QuotePreview } from "@/lib/quote";

interface QuoteBlockProps {
  quote: QuotePreview;
  isOwn: boolean;
  onJump?: (messageId: string) => void;
}

/** The quoted message shown at the top of a reply bubble. Clicking it jumps to the original. */
export function QuoteBlock({ quote, isOwn, onJump }: QuoteBlockProps) {
  const isJumpable = Boolean(onJump) && !quote.isUnavailable && !quote.isLoading;

  const content = quote.isLoading ? (
    <span className="flex items-center gap-1.5 text-xs opacity-70">
      <Loader2 className="h-3 w-3 animate-spin" />
      Loading quoted message…
    </span>
  ) : (
    <>
      {quote.senderLabel && <span className="block truncate text-xs font-semibold">{quote.senderLabel}</span>}
      <span
        className={cn(
          "line-clamp-2 block break-words text-xs",
          (quote.isUnavailable || quote.isDeleted) && "italic opacity-70"
        )}
      >
        {quote.snippet}
      </span>
    </>
  );

  const className = cn(
    "mb-1.5 block w-full rounded-lg border-l-4 px-2.5 py-1.5 text-left",
    isOwn ? "border-primary-foreground/70 bg-black/15" : "border-primary bg-black/10",
    isJumpable && "cursor-pointer hover:bg-black/20"
  );

  if (!isJumpable) {
    return <div className={className}>{content}</div>;
  }

  return (
    <button
      type="button"
      className={className}
      onClick={() => onJump?.(quote.messageId)}
      aria-label={`Jump to the quoted message: ${quote.snippet}`}
    >
      {content}
    </button>
  );
}
