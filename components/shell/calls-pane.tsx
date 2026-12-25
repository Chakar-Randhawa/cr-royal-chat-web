"use client";

import { Phone, Video } from "lucide-react";
import { DisplayName } from "@/components/profile/display-name";
import { CallsIllustration } from "@/components/illustrations/illustrations";
import { ContactListSkeleton } from "@/components/skeletons/skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import { ProfileAvatar } from "@/components/profile/avatar";
import { PaneHeader } from "@/components/shell/pane-header";
import { CallHistory } from "@/components/shell/call-history";
import { Button } from "@/components/ui/button";
import { useCalling } from "@/context/calling-context";
import { useBlockedUserIds } from "@/hooks/use-blocked-user-ids";
import type { CallMediaType } from "@/lib/call-types";
import type { RoomListItemData } from "@/lib/room-list";

interface CallsPaneProps {
  rooms: RoomListItemData[];
  isLoading: boolean;
  selfUserId: string;
}

export function CallsPane({ rooms, isLoading, selfUserId }: CallsPaneProps) {
  const { status, startCall } = useCalling();
  const blockedIds = useBlockedUserIds(selfUserId);
  const isBusy = status !== "idle";

  function call(room: RoomListItemData, mediaType: CallMediaType) {
    void startCall(
      room.roomId,
      { userId: room.otherUser.id, username: room.otherUser.username, avatarColor: room.otherUser.avatarColor },
      mediaType
    );
  }

  return (
    <>
      <PaneHeader title="Calls" subtitle="Start a voice or video call." />
      <CallHistory selfUserId={selfUserId} />

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {isLoading ? (
          <ContactListSkeleton />
        ) : rooms.length === 0 ? (
          <EmptyState
            compact
            illustration={<CallsIllustration />}
            title="No one to call yet"
            description="Start a chat first — you can call anyone you’re chatting with."
          />
        ) : (
          <ul>
            {rooms.map((room) => {
              const isBlocked = blockedIds.has(room.otherUser.id);
              const disabled = isBusy || isBlocked;
              const hint = isBlocked ? "Unblock this user to call them" : undefined;
              return (
                <li key={room.roomId} className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-secondary">
                  <ProfileAvatar username={room.otherUser.username} color={room.otherUser.avatarColor} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium"><DisplayName username={room.otherUser.username} /></span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 w-9 p-0"
                    disabled={disabled}
                    title={hint}
                    aria-label={`Voice call @${room.otherUser.username}`}
                    onClick={() => call(room, "audio")}
                  >
                    <Phone className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 w-9 p-0"
                    disabled={disabled}
                    title={hint}
                    aria-label={`Video call @${room.otherUser.username}`}
                    onClick={() => call(room, "video")}
                  >
                    <Video className="h-4 w-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
