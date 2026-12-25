"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ErrorIllustration } from "@/components/illustrations/illustrations";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

interface ErrorViewProps {
  error: Error & { digest?: string };
  reset: () => void;
  /** "page" fills the screen; "pane" sits inside the app shell and leaves it usable. */
  variant: "page" | "pane";
}

/**
 * The screen shown when something throws. It never prints the error's own
 * message — in production that can reveal internals — only a short
 * reference (`digest`) that matches the server log, so a bug report can be traced.
 */
export function ErrorView({ error, reset, variant }: ErrorViewProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const content = (
    <EmptyState
      illustration={<ErrorIllustration />}
      title="Something went wrong"
      description="That didn’t work, and it isn’t something you did. You can try again, or go back to your chats."
    >
      <div className="flex flex-wrap justify-center gap-2 pt-1">
        <Button type="button" onClick={reset}>
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard/chat">Go to chats</Link>
        </Button>
      </div>
      {error.digest && <p className="pt-2 text-xs text-muted-foreground">Reference: {error.digest}</p>}
    </EmptyState>
  );

  return variant === "page" ? (
    <main className="flex min-h-[100dvh] items-center justify-center p-6">{content}</main>
  ) : (
    <div className="flex flex-1 items-center justify-center">{content}</div>
  );
}
