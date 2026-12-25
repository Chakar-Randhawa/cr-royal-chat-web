"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSignOut } from "@/hooks/use-sign-out";

/**
 * Wraps any trigger element (`children`) with a confirmation step, so a
 * stray tap on the log-out icon never ends the session by accident.
 */
export function LogoutDialog({ children }: { children: React.ReactNode }) {
  const { signOut, isSigningOut, error } = useSignOut();

  return (
    <DialogPrimitive.Root>
      <DialogPrimitive.Trigger asChild>{children}</DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm animate-fade-in" />
        <DialogPrimitive.Content
          className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card p-6 shadow-2xl shadow-black/40 animate-fade-in"
          // Don't let the dialog be dismissed halfway through signing out.
          onEscapeKeyDown={(event) => isSigningOut && event.preventDefault()}
          onInteractOutside={(event) => isSigningOut && event.preventDefault()}
        >
          <DialogPrimitive.Title className="text-base font-semibold">Log out?</DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1.5 text-sm text-muted-foreground">
            You’ll need your email and password to sign back in. Messages that haven’t been sent yet
            on this device will be discarded.
          </DialogPrimitive.Description>

          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <DialogPrimitive.Close asChild>
              <Button type="button" variant="outline" size="sm" disabled={isSigningOut}>
                Cancel
              </Button>
            </DialogPrimitive.Close>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isSigningOut}
              onClick={() => void signOut()}
            >
              {isSigningOut ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Logging out" /> : "Log out"}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
