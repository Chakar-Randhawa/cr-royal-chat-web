"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { DisplayName } from "@/components/profile/display-name";
import { StatusIllustration } from "@/components/illustrations/illustrations";
import { StatusListSkeleton } from "@/components/skeletons/skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import { ProfileAvatar } from "@/components/profile/avatar";
import { StoriesViewer } from "@/components/dashboard/stories-viewer";
import { StoryRing } from "@/components/dashboard/story-ring";
import { PaneHeader } from "@/components/shell/pane-header";
import { useStories } from "@/hooks/use-stories";
import { formatRelativeTime } from "@/lib/format-time";

interface StatusPaneProps {
  selfUserId: string;
  selfUsername: string;
  selfAvatarColor: string;
}

export function StatusPane({ selfUserId, selfUsername, selfAvatarColor }: StatusPaneProps) {
  const { storyGroups, isLoading, markSeen } = useStories(selfUserId);
  const [openGroupIndex, setOpenGroupIndex] = useState<number | null>(null);

  const selfGroup = storyGroups.find((group) => group.userId === selfUserId);
  const otherGroups = storyGroups.filter((group) => group.userId !== selfUserId);

  return (
    <>
      <PaneHeader title="Status" subtitle="Updates disappear after 24 hours." />

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <div className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-secondary">
          <button
            type="button"
            disabled={!selfGroup}
            onClick={() => selfGroup && setOpenGroupIndex(storyGroups.indexOf(selfGroup))}
            className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
          >
            {selfGroup ? (
              <StoryRing hasUnseen={false} username={selfUsername} avatarColor={selfAvatarColor} />
            ) : (
              <ProfileAvatar username={selfUsername} color={selfAvatarColor} />
            )}
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">My status</span>
              <span className="block truncate text-xs text-muted-foreground">
                {selfGroup
                  ? formatRelativeTime(selfGroup.stories[selfGroup.stories.length - 1]?.createdAt ?? "")
                  : "Add a status update"}
              </span>
            </span>
          </button>
          <Link
            href="/dashboard/stories/create"
            aria-label="Add status update"
            title="Add status update"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
          </Link>
        </div>

        <h2 className="px-3 pb-1 pt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Recent updates
        </h2>

        {isLoading ? (
          <StatusListSkeleton />
        ) : otherGroups.length === 0 ? (
          <EmptyState
            compact
            illustration={<StatusIllustration />}
            title="No recent updates"
            description="When someone shares a status, it appears here for 24 hours."
          />
        ) : (
          <ul>
            {otherGroups.map((group) => (
              <li key={group.userId}>
                <button
                  type="button"
                  onClick={() => setOpenGroupIndex(storyGroups.indexOf(group))}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left hover:bg-secondary"
                >
                  <StoryRing
                    hasUnseen={group.hasUnseen}
                    username={group.username}
                    avatarColor={group.avatarColor}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium"><DisplayName username={group.username} /></span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatRelativeTime(group.stories[group.stories.length - 1]?.createdAt ?? "")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {openGroupIndex !== null && (
        <StoriesViewer
          selfUserId={selfUserId}
          groups={storyGroups}
          initialGroupIndex={openGroupIndex}
          onClose={() => setOpenGroupIndex(null)}
          onGroupViewed={markSeen}
        />
      )}
    </>
  );
}
