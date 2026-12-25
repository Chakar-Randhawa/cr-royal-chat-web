"use client";

import Link from "next/link";
import { Bell, ChevronRight, KeyRound, LogOut, MessageSquareText, Palette, ShieldCheck, UserRound, Zap, type LucideIcon } from "lucide-react";
import { DisplayName } from "@/components/profile/display-name";
import { ProfileAvatar } from "@/components/profile/avatar";
import { LogoutDialog } from "@/components/shell/logout-dialog";
import { PaneHeader } from "@/components/shell/pane-header";
import { cn } from "@/lib/utils";

interface SettingsItem {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
}

const SETTINGS_ITEMS: readonly SettingsItem[] = [
  { href: "/dashboard/profile", label: "Profile", description: "Bio, avatar colour and AI business mode", icon: UserRound },
  { href: "/dashboard/settings/account", label: "Account", description: "Email and password", icon: KeyRound },
  { href: "/dashboard/settings/privacy", label: "Privacy", description: "Online status and blocked users", icon: ShieldCheck },
  { href: "/dashboard/settings/chat", label: "Chat", description: "Enter key and text size", icon: MessageSquareText },
  { href: "/dashboard/settings/appearance", label: "Appearance", description: "Choose a theme", icon: Palette },
  { href: "/dashboard/settings/notifications", label: "Notifications", description: "Push alerts on this device", icon: Bell },
  { href: "/dashboard/quick-replies", label: "Quick replies", description: "Saved responses you insert with “/”", icon: Zap },
];

interface SettingsPaneProps {
  pathname: string;
  selfUsername: string;
  selfAvatarColor: string;
}

const ROW_CLASSES = "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-secondary";

export function SettingsPane({ pathname, selfUsername, selfAvatarColor }: SettingsPaneProps) {
  return (
    <>
      <PaneHeader title="Settings" />

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <Link href="/dashboard/profile" className={cn(ROW_CLASSES, "mb-2")}>
          <ProfileAvatar username={selfUsername} color={selfAvatarColor} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium"><DisplayName username={selfUsername} /></span>
            <span className="block text-xs text-muted-foreground">View and edit your profile</span>
          </span>
        </Link>

        <ul className="border-t border-border pt-2">
          {SETTINGS_ITEMS.map(({ href, label, description, icon: Icon }) => {
            const isActive = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(ROW_CLASSES, isActive && "bg-secondary")}
                >
                  <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{label}</span>
                    <span className="block truncate text-xs text-muted-foreground">{description}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mt-2 border-t border-border pt-2">
          <LogoutDialog>
            <button type="button" className={cn(ROW_CLASSES, "text-destructive")}>
              <LogOut className="h-5 w-5 shrink-0" />
              <span className="text-sm font-medium">Log out</span>
            </button>
          </LogoutDialog>
        </div>
      </div>
    </>
  );
}
