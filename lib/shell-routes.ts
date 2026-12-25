/**
 * Which app-shell section a pathname belongs to, and whether it is
 * showing a "detail" screen (a conversation, a settings page, the
 * story composer …) rather than the section's own list.
 *
 * On wide screens the list pane and detail pane sit side by side, so
 * `hasDetail` is irrelevant there; on phones it decides which of the
 * two panes fills the screen and whether the bottom tab bar shows.
 */
export type ShellSection = "chats" | "status" | "calls" | "settings";

export interface ShellRoute {
  section: ShellSection;
  hasDetail: boolean;
}

/** Existing URLs (manifest shortcuts, push links) are kept as they are. */
const SECTION_PREFIXES: ReadonlyArray<{ prefix: string; section: ShellSection }> = [
  { prefix: "/dashboard/chat", section: "chats" },
  { prefix: "/dashboard/status", section: "status" },
  { prefix: "/dashboard/stories", section: "status" },
  { prefix: "/dashboard/calls", section: "calls" },
  { prefix: "/dashboard/settings", section: "settings" },
  { prefix: "/dashboard/profile", section: "settings" },
  { prefix: "/dashboard/quick-replies", section: "settings" },
];

/** Normalises "/a/b/" → "/a/b" and strips any query or hash. */
function normalise(pathname: string): string {
  const withoutSuffix = pathname.split(/[?#]/)[0] ?? "";
  const trimmed = withoutSuffix.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function resolveShellRoute(pathname: string): ShellRoute {
  const path = normalise(pathname);

  for (const { prefix, section } of SECTION_PREFIXES) {
    if (path === prefix) return { section, hasDetail: isDetailOnlySection(prefix) };
    if (path.startsWith(`${prefix}/`)) return { section, hasDetail: true };
  }

  // Group screens sit beside the chat list and use the full width on phones.
  if (path === "/dashboard/groups" || path.startsWith("/dashboard/groups/")) {
    return { section: "chats", hasDetail: true };
  }

  // Unknown dashboard path: fall back to the chat list.
  return { section: "chats", hasDetail: false };
}

/**
 * Settings sub-pages that live at a section-like URL of their own
 * (profile, quick replies) are always a detail screen, even though
 * the URL has no further segment.
 */
function isDetailOnlySection(prefix: string): boolean {
  return prefix === "/dashboard/profile" || prefix === "/dashboard/quick-replies";
}
