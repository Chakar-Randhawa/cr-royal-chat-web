"use client";

import { ShieldCheck, ShieldOff } from "lucide-react";
import { ReportUser } from "@/components/chat/report-user";
import { DisplayName } from "@/components/profile/display-name";
import { PresenceDot } from "@/components/chat/presence-dot";
import { ProfileAvatar } from "@/components/profile/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useContactAbout } from "@/hooks/use-contact-about";
import type { PresenceStatus } from "@/lib/chat-types";

interface ContactInfoSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  username: string;
  avatarColor: string;
  userId: string;
  status: PresenceStatus;
  /** Already formatted, e.g. "Online" or "Last seen 5m ago". */
  presenceText: string;
  isBlocked: boolean;
  onToggleBlock: () => void;
  isSecretActive: boolean;
}

export function ContactInfoSheet({
  open,
  onOpenChange,
  username,
  avatarColor,
  userId,
  status,
  presenceText,
  isBlocked,
  onToggleBlock,
  isSecretActive,
}: ContactInfoSheetProps) {
  const about = useContactAbout(userId, open);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <SheetHeader>
          <SheetTitle>Contact info</SheetTitle>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-8 overflow-y-auto p-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <ProfileAvatar username={username} color={avatarColor} size="lg" />
            <p className="text-lg font-semibold"><DisplayName username={username} /></p>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <PresenceDot status={status} />
              {presenceText}
            </p>
          </div>

          <section aria-labelledby="contact-about-heading" className="space-y-2">
            <h3 id="contact-about-heading" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              About
            </h3>
            {about.status === "loading" || about.status === "idle" ? (
              <div role="status" aria-label="Loading about" aria-busy="true" className="space-y-2">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-2/3" />
              </div>
            ) : about.status === "error" ? (
              <p role="alert" className="text-sm text-destructive">
                Couldn’t load this.
              </p>
            ) : about.bio ? (
              <p className="whitespace-pre-wrap break-words text-sm">{about.bio}</p>
            ) : (
              <p className="text-sm text-muted-foreground">@{username} hasn’t written anything yet.</p>
            )}
          </section>

          {isSecretActive && (
            <p className="flex items-start gap-2 rounded-lg bg-secondary p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
              Secret Mode is on: text messages in this chat are end-to-end encrypted.
            </p>
          )}

          <Button type="button" variant="outline" className="w-full" onClick={onToggleBlock}>
            {isBlocked ? (
              <>
                <ShieldCheck className="mr-2 h-4 w-4" /> Unblock @{username}
              </>
            ) : (
              <>
                <ShieldOff className="mr-2 h-4 w-4" /> Block @{username}
              </>
            )}
          </Button>
        </div>
        <ReportUser username={username} />
      </SheetContent>
    </Sheet>
  );
}
