"use client";

import Link from "next/link";
import { RoomListSkeleton } from "@/components/skeletons/skeletons";
import { RoomList } from "@/components/chat/room-list";
import { Button } from "@/components/ui/button";
import type { RoomListItemData } from "@/lib/room-list";

interface ChatsPaneProps {
  rooms: RoomListItemData[];
  isLoading: boolean;
  hasError: boolean;
  onRetry: () => void;
  selfUserId: string;
}

export function ChatsPane({ rooms, isLoading, hasError, onRetry, selfUserId }: ChatsPaneProps) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
      <Link href="/dashboard/groups" className="mb-2 block rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-secondary">
        Groups
      </Link>
      {hasError && (
        <div
          role="alert"
          className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <span>Couldn’t refresh your chats.</span>
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}

      {isLoading ? (
        <RoomListSkeleton />
      ) : (
        <RoomList rooms={rooms} selfUserId={selfUserId} />
      )}
    </div>
  );
}
