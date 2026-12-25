export interface BlockedRow {
  blocked_id: string;
  created_at: string;
}

export interface BlockedProfile {
  id: string;
  username: string;
  avatar_color: string;
}

export interface BlockedUser {
  id: string;
  username: string;
  avatarColor: string;
  blockedAt: string;
}

const FALLBACK_COLOR = "#6B7280";

/**
 * Joins the block list with the blocked people's public profiles, newest
 * block first. A profile that can no longer be read (the account was
 * removed) still appears — otherwise the block would be impossible to see
 * or undo — under a neutral placeholder name.
 */
export function joinBlockedUsers(rows: readonly BlockedRow[], profiles: readonly BlockedProfile[]): BlockedUser[] {
  const byId = new Map(profiles.map((profile) => [profile.id, profile]));

  return rows
    .map((row) => {
      const profile = byId.get(row.blocked_id);
      return {
        id: row.blocked_id,
        username: profile?.username ?? "unknown user",
        avatarColor: profile?.avatar_color ?? FALLBACK_COLOR,
        blockedAt: row.created_at,
      };
    })
    .sort((a, b) => b.blockedAt.localeCompare(a.blockedAt));
}
