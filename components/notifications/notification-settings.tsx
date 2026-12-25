"use client";

import { Bell, BellOff, BellRing, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePushSubscription } from "@/hooks/use-push-subscription";

const COPY = {
  unsupported: "This browser, or this deployment, doesn’t support push notifications.",
  denied: "Notifications are blocked for this site. Allow them in your browser’s site settings, then come back.",
  unsubscribed: "Get a notification for new messages even when CR Royal Chat is closed.",
  subscribed: "This device receives notifications for new messages. Muted chats stay silent.",
} as const;

export function NotificationSettings() {
  const { state, subscribe, unsubscribe } = usePushSubscription();

  if (state === "loading") {
    return (
      <div className="flex justify-center py-8" role="status" aria-label="Checking notification status">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="flex items-start gap-3">
        {state === "subscribed" ? (
          <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        ) : state === "unsubscribed" ? (
          <Bell className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
        ) : (
          <BellOff className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
        )}
        <p className="text-sm text-muted-foreground">{COPY[state]}</p>
      </div>

      {state === "unsubscribed" && (
        <Button type="button" className="w-full sm:w-auto" onClick={() => void subscribe()}>
          Enable notifications
        </Button>
      )}
      {state === "subscribed" && (
        <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => void unsubscribe()}>
          Turn off notifications
        </Button>
      )}
    </div>
  );
}
