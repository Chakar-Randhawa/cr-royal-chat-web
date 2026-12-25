import { CircleDashed, MessageSquare, Phone, Settings, type LucideIcon } from "lucide-react";
import type { ShellSection } from "@/lib/shell-routes";

export interface NavItem {
  section: ShellSection;
  label: string;
  href: string;
  icon: LucideIcon;
}

/** Order here is the order shown in the side rail and the bottom bar. */
export const NAV_ITEMS: readonly NavItem[] = [
  { section: "chats", label: "Chats", href: "/dashboard/chat", icon: MessageSquare },
  { section: "status", label: "Status", href: "/dashboard/status", icon: CircleDashed },
  { section: "calls", label: "Calls", href: "/dashboard/calls", icon: Phone },
  { section: "settings", label: "Settings", href: "/dashboard/settings", icon: Settings },
];

/** Unread counts are capped so the badge never outgrows its pill. */
export function formatBadgeCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}
