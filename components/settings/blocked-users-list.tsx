"use client";

import { useState } from "react";
import { ProfileAvatar } from "@/components/profile/avatar";
import { ShieldIllustration } from "@/components/illustrations/illustrations";
import { ListRowsSkeleton } from "@/components/skeletons/skeletons";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useBlockedUsers } from "@/hooks/use-blocked-users";

export function BlockedUsersList({ selfUserId }: { selfUserId: string }) {
  const { users, status, unblock, retry } = useBlockedUsers(selfUserId);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleUnblock(id: string) {
    setError(null);
    setBusyId(id);
    const ok = await unblock(id);
    setBusyId(null);
    if (!ok) setError("Couldn’t unblock. Check your connection and try again.");
  }

  if (status === "loading") return <ListRowsSkeleton label="Loading blocked users" count={3} />;

  if (status === "error") {
    return (
      <div role="alert" className="space-y-3 rounded-xl border border-border p-4 text-sm">
        <p className="text-destructive">Couldn’t load your blocked users.</p>
        <Button type="button" variant="outline" size="sm" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  }

  if (users.length === 0) {
    return (
      <EmptyState
        compact
        illustration={<ShieldIllustration />}
        title="You haven’t blocked anyone"
        description="Someone you block can’t message or call you. Block people from their chat’s contact info."
      />
    );
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border rounded-xl border border-border">
        {users.map((user) => (
          <li key={user.id} className="flex items-center gap-3 p-3">
            <ProfileAvatar username={user.username} color={user.avatarColor} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">@{user.username}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busyId === user.id}
              onClick={() => void handleUnblock(user.id)}
              aria-label={`Unblock @${user.username}`}
            >
              Unblock
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
