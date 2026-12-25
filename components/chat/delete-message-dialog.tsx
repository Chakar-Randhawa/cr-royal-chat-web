"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DeleteMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  otherUsername: string;
  isDeleting: boolean;
  onConfirm: () => void;
}

export function DeleteMessageDialog({
  open,
  onOpenChange,
  otherUsername,
  isDeleting,
  onConfirm,
}: DeleteMessageDialogProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !isDeleting && onOpenChange(next)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm animate-fade-in" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card p-6 shadow-2xl shadow-black/40 animate-fade-in">
          <DialogPrimitive.Title className="text-base font-semibold">Delete message?</DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1.5 text-sm text-muted-foreground">
            This removes the message for you and @{otherUsername}. They will see that a message was deleted.
            This can’t be undone.
          </DialogPrimitive.Description>

          <div className="mt-5 flex justify-end gap-2">
            <DialogPrimitive.Close asChild>
              <Button type="button" variant="outline" size="sm" disabled={isDeleting}>
                Cancel
              </Button>
            </DialogPrimitive.Close>
            <Button type="button" variant="destructive" size="sm" disabled={isDeleting} onClick={onConfirm}>
              {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Deleting" /> : "Delete"}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
