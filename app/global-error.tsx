"use client";

import "./globals.css";

/**
 * Last resort: runs only if the ROOT layout itself throws, so it must supply
 * its own <html> and <body>. Deliberately dependency-free (no providers, no
 * data) so it can render even when everything else is broken.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 p-6 text-center">
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="max-w-xs text-sm text-muted-foreground">
            CR Royal Chat hit an unexpected problem. Reloading usually fixes it.
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Reload
          </button>
          {error.digest && <p className="text-xs text-muted-foreground">Reference: {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}
