"use client";

import { usePathname } from "next/navigation";
import { AuthSessionWatcher } from "@/components/shell/auth-session-watcher";
import { ChatPreferencesApplier } from "@/components/shell/chat-preferences-applier";
import { BottomNav } from "@/components/shell/bottom-nav";
import { CallsPane } from "@/components/shell/calls-pane";
import { ChatsPane } from "@/components/shell/chats-pane";
import { NavRail } from "@/components/shell/nav-rail";
import { SettingsPane } from "@/components/shell/settings-pane";
import { StatusPane } from "@/components/shell/status-pane";
import { useRoomList } from "@/hooks/use-room-list";
import { useUnreadBadge } from "@/hooks/use-unread-badge";
import { resolveShellRoute } from "@/lib/shell-routes";
import { cn } from "@/lib/utils";

interface AppShellProps {
  selfUserId: string;
  selfUsername: string;
  selfAvatarColor: string;
  children: React.ReactNode;
}

/**
 * The signed-in app frame: a navigation rail, a list pane (chats,
 * status updates, calls or settings) and a detail pane (the open
 * conversation or page).
 *
 * Wide screens show rail + list + detail side by side. Phones show ONE
 * of list / detail at a time with a bottom tab bar — the tab bar is
 * hidden while a detail screen is open so a conversation gets the whole
 * screen. All of this is plain CSS driven by `hasDetail`; the panes
 * stay mounted across navigation, so search text, label filters and
 * scroll position survive switching conversations.
 */
export function AppShell({ selfUserId, selfUsername, selfAvatarColor, children }: AppShellProps) {
  const pathname = usePathname();
  const { section, hasDetail } = resolveShellRoute(pathname);

  // One subscription each, shared by every pane below.
  const { rooms, isLoading, hasError, refresh } = useRoomList(selfUserId);
  const { totalUnread } = useUnreadBadge(selfUserId);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-background pt-[env(safe-area-inset-top)] text-foreground">
      <AuthSessionWatcher />
      <ChatPreferencesApplier />

      <NavRail
        activeSection={section}
        unreadCount={totalUnread}
        selfUsername={selfUsername}
        selfAvatarColor={selfAvatarColor}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1">
          <aside
            className={cn(
              "min-h-0 min-w-0 flex-col border-border md:flex md:w-[22rem] md:flex-none md:border-r lg:w-96",
              hasDetail ? "hidden" : "flex flex-1"
            )}
          >
            {section === "chats" && (
              <ChatsPane
                rooms={rooms}
                isLoading={isLoading}
                hasError={hasError}
                onRetry={refresh}
                selfUserId={selfUserId}
              />
            )}
            {section === "status" && (
              <StatusPane selfUserId={selfUserId} selfUsername={selfUsername} selfAvatarColor={selfAvatarColor} />
            )}
            {section === "calls" && <CallsPane rooms={rooms} isLoading={isLoading} selfUserId={selfUserId} />}
            {section === "settings" && (
              <SettingsPane pathname={pathname} selfUsername={selfUsername} selfAvatarColor={selfAvatarColor} />
            )}
          </aside>

          <main
            className={cn(
              "min-h-0 min-w-0 flex-1 flex-col",
              hasDetail ? "flex pb-[env(safe-area-inset-bottom)]" : "hidden md:flex"
            )}
          >
            {children}
          </main>
        </div>

        {!hasDetail && <BottomNav activeSection={section} unreadCount={totalUnread} />}
      </div>
    </div>
  );
}
