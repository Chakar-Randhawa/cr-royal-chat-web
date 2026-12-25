const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * Compact "how long ago" label for lists ("just now", "5m ago", "3h ago",
 * "2d ago"). Timestamps in the future (small clock skew between the
 * server and this device) are treated as "just now" instead of showing
 * a negative duration.
 */
export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";

  const diff = Math.max(0, now - then);
  if (diff < MINUTE_MS) return "just now";
  if (diff < HOUR_MS) return `${Math.floor(diff / MINUTE_MS)}m ago`;
  if (diff < DAY_MS) return `${Math.floor(diff / HOUR_MS)}h ago`;
  return `${Math.floor(diff / DAY_MS)}d ago`;
}

/**
 * "Online" / "Away" / "Last seen 5m ago" for a contact. A null `lastSeenAt`
 * means they hide their presence (or were never seen): say only "Offline",
 * never guess a time.
 */
export function formatLastSeen(
  status: "online" | "offline" | "away",
  lastSeenAt: string | null,
  now: number = Date.now()
): string {
  if (status === "online") return "Online";
  if (status === "away") return "Away";
  if (!lastSeenAt) return "Offline";

  const seen = new Date(lastSeenAt).getTime();
  if (Number.isNaN(seen)) return "Offline";

  const diffMinutes = Math.floor(Math.max(0, now - seen) / MINUTE_MS);
  if (diffMinutes < 1) return "Last seen just now";
  if (diffMinutes < 60) return `Last seen ${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Last seen ${diffHours}h ago`;

  return `Last seen ${Math.floor(diffHours / 24)}d ago`;
}
