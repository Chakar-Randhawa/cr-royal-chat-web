import { cn } from "@/lib/utils";
import type { PresenceStatus } from "@/lib/chat-types";

const STATUS_COLOR: Record<PresenceStatus, string> = {
  online: "bg-emerald-400",
  away: "bg-amber-400",
  offline: "bg-muted-foreground/40",
};

export function PresenceDot({ status }: { status: PresenceStatus }) {
  return (
    <span
      className={cn(
        "block h-2.5 w-2.5 rounded-full ring-2 ring-card",
        STATUS_COLOR[status]
      )}
      aria-label={status}
    />
  );
}
