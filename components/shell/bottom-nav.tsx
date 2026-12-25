import Link from "next/link";
import { NavBadge } from "@/components/shell/nav-badge";
import { NAV_ITEMS } from "@/components/shell/nav-items";
import type { ShellSection } from "@/lib/shell-routes";
import { cn } from "@/lib/utils";

interface BottomNavProps {
  activeSection: ShellSection;
  unreadCount: number;
}

/** Tab bar for phones; the shell hides it while a conversation or page is open. */
export function BottomNav({ activeSection, unreadCount }: BottomNavProps) {
  return (
    <nav
      aria-label="Main navigation"
      className="grid shrink-0 grid-cols-4 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {NAV_ITEMS.map(({ section, label, href, icon: Icon }) => {
        const isActive = section === activeSection;
        return (
          <Link
            key={section}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors",
              isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span className="relative">
              <Icon className="h-5 w-5" />
              {section === "chats" && <NavBadge count={unreadCount} />}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
