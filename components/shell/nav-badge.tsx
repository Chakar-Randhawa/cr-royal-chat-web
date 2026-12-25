import { formatBadgeCount } from "@/components/shell/nav-items";

export function NavBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      className="absolute -right-1 -top-1 min-w-[1.25rem] rounded-full bg-destructive px-1 text-center text-[10px] font-semibold leading-5 text-destructive-foreground"
      aria-label={`${count} unread`}
    >
      {formatBadgeCount(count)}
    </span>
  );
}
