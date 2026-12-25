"use client";

import { useProfileIdentity } from "@/hooks/use-profile-identity";

/** The chosen display name, or @username when there is none. */
export function DisplayName({ username }: { username: string }) {
  return <>{useProfileIdentity(username)?.displayName ?? `@${username}`}</>;
}
