"use client";

import Link from "next/link";
import { LogOut } from "lucide-react";
import { ProfileAvatar } from "@/components/profile/avatar";
import { LogoutDialog } from "@/components/shell/logout-dialog";
import { NavBadge } from "@/components/shell/nav-badge";
import { NAV_ITEMS } from "@/components/shell/nav-items";
import type { ShellSection } from "@/lib/shell-routes";
import { cn } from "@/lib/utils";

interface NavRailProps {
  activeSection: ShellSection;
  unreadCount: number;
  selfUsername: string;
  selfAvatarColor: string;
}

/** Vertical icon rail — the primary navigation on tablets and desktops. */
export function NavRail({ activeSection, unreadCount, selfUsername, selfAvatarColor }: NavRailProps) {
  return (
    <nav
      aria-label="Main navigation"
      className="hidden w-[4.5rem] shrink-0 flex-col items-center border-r border-border bg-card py-4 md:flex"
    >
      <ul className="flex flex-1 flex-col items-center gap-1">
        {NAV_ITEMS.map(({ section, label, href, icon: Icon }) => {
          const isActive = section === activeSection;
          return (
            <li key={section}>
              <Link
                href={href}
                aria-label={label}
                aria-current={isActive ? "page" : undefined}
                title={label}
                className={cn(
                  "relative flex h-12 w-12 items-center justify-center rounded-xl transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                {section === "chats" && <NavBadge count={unreadCount} />}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col items-center gap-3">
        <LogoutDialog>
          <button
            type="button"
            aria-label="Log out"
            title="Log out"
            className="flex h-12 w-12 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </LogoutDialog>
        <Link href="/dashboard/profile" aria-label="Your profile" title="Your profile">
          <ProfileAvatar username={selfUsername} color={selfAvatarColor} size="sm" />
        </Link>
      </div>
    </nav>
  );
}
