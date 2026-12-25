"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Archive, ArchiveRestore, BellOff, MoreVertical, Pin, PinOff, Tag as TagIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DisplayName } from "@/components/profile/display-name";
import { ProfileAvatar } from "@/components/profile/avatar";
import { PresenceDot } from "@/components/chat/presence-dot";
import { LabelPill } from "@/components/chat/label-pill";
import { usePresence } from "@/hooks/use-presence";
import type { Label } from "@/hooks/use-labels";
import type { RoomSettings } from "@/hooks/use-room-settings";
import { cn } from "@/lib/utils";
import type { RoomListItemData } from "@/lib/room-list";

export type { RoomListItemData } from "@/lib/room-list";

interface RoomListItemProps {
  data: RoomListItemData;
  allLabels: Label[];
  attachedLabelIds: string[];
  onToggleLabel: (labelId: string) => void;
  settings?: RoomSettings;
  onToggleMute: () => void;
  onTogglePin: () => void;
  onToggleArchive: () => void;
}

export function RoomListItem({
  data,
  allLabels,
  attachedLabelIds,
  onToggleLabel,
  settings,
  onToggleMute,
  onTogglePin,
  onToggleArchive,
}: RoomListItemProps) {
  const pathname = usePathname();
  const isActive = pathname === `/dashboard/chat/${data.roomId}`;
  const presence = usePresence();
  const liveStatus = presence[data.otherUser.id]?.status ?? data.otherUser.status;
  const attachedLabels = allLabels.filter((l) => attachedLabelIds.includes(l.id));
  const isUnread = data.lastMessage?.isUnread && !settings?.isMuted;

  return (
    <div
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "group flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-secondary",
        isActive && "bg-secondary"
      )}
    >
      <Link href={`/dashboard/chat/${data.roomId}`} className="relative shrink-0">
        <ProfileAvatar username={data.otherUser.username} color={data.otherUser.avatarColor} />
        <span className="absolute -bottom-0.5 -right-0.5">
          <PresenceDot status={liveStatus} />
        </span>
      </Link>

      <Link href={`/dashboard/chat/${data.roomId}`} className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {settings?.isPinned && <Pin className="h-3 w-3 shrink-0 fill-current text-muted-foreground" />}
          <span className={cn("truncate text-sm", isUnread ? "font-semibold" : "font-medium")}>
            <DisplayName username={data.otherUser.username} />
          </span>
          {settings?.isMuted && <BellOff className="h-3 w-3 shrink-0 text-muted-foreground" />}
        </div>
        <p
          className={cn(
            "truncate text-xs",
            isUnread ? "font-medium text-foreground" : "text-muted-foreground"
          )}
        >
          {data.lastMessage
            ? `${data.lastMessage.isOwn ? "You: " : ""}${data.lastMessage.content}`
            : "No messages yet"}
        </p>
        {attachedLabels.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {attachedLabels.map((label) => (
              <LabelPill key={label.id} name={label.name} colorHex={label.colorHex} size="sm" />
            ))}
          </div>
        )}
      </Link>

      {isUnread && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />}

      {allLabels.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="shrink-0 rounded-md p-1.5 text-muted-foreground opacity-0 transition-opacity hover:bg-card hover:text-foreground group-hover:opacity-100 data-[state=open]:opacity-100"
              aria-label="Tag conversation"
            >
              <TagIcon className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-2">
            <p className="mb-1.5 px-1 text-xs font-medium text-muted-foreground">Tag this chat</p>
            <div className="flex flex-wrap gap-1.5 p-1">
              {allLabels.map((label) => (
                <LabelPill
                  key={label.id}
                  name={label.name}
                  colorHex={label.colorHex}
                  size="sm"
                  active={attachedLabelIds.includes(label.id)}
                  onClick={() => onToggleLabel(label.id)}
                />
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="shrink-0 rounded-md p-1.5 text-muted-foreground opacity-0 transition-opacity hover:bg-card hover:text-foreground group-hover:opacity-100 data-[state=open]:opacity-100"
            aria-label="More options"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={onTogglePin}>
            {settings?.isPinned ? (
              <>
                <PinOff className="mr-2 h-4 w-4" /> Unpin chat
              </>
            ) : (
              <>
                <Pin className="mr-2 h-4 w-4" /> Pin chat
              </>
            )}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onToggleMute}>
            <BellOff className="mr-2 h-4 w-4" /> {settings?.isMuted ? "Unmute" : "Mute"} notifications
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onToggleArchive}>
            {settings?.isArchived ? (
              <>
                <ArchiveRestore className="mr-2 h-4 w-4" /> Unarchive chat
              </>
            ) : (
              <>
                <Archive className="mr-2 h-4 w-4" /> Archive chat
              </>
            )}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
