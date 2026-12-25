"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { StoryGroup, StoryItem } from "@/lib/chat-types";
import type { Database } from "@/types/database.types";

type StoryRow = Database["public"]["Tables"]["stories"]["Row"];

function rowToStoryItem(row: StoryRow): StoryItem {
  return {
    id: row.id,
    userId: row.user_id,
    mediaUrl: row.media_url,
    caption: row.caption,
    mimeType: row.mime_type,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

interface UseStoriesResult {
  storyGroups: StoryGroup[];
  isLoading: boolean;
  markSeen: (userId: string) => void;
}

export function useStories(selfUserId: string): UseStoriesResult {
  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [seenUserIds, setSeenUserIds] = useState<Set<string>>(new Set());
  const supabase = createClient();

  async function loadStories() {
    const { data, error } = await supabase
      .from("stories")
      .select("*, profiles(id, username, avatar_color)")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: true });

    if (error || !data) {
      setIsLoading(false);
      return;
    }

    const { data: views } = await supabase.from("story_views").select("story_id").eq("viewer_id", selfUserId);
    const viewed = new Set((views ?? []).map((v) => v.story_id));

    const groups = new Map<string, StoryGroup>();
    for (const row of data) {
      const profile = row.profiles as unknown as {
        id: string;
        username: string;
        avatar_color: string;
      } | null;
      if (!profile) continue;

      const existing = groups.get(row.user_id);
      const item = rowToStoryItem(row);

      if (existing) {
        existing.stories.push(item);
      } else {
        groups.set(row.user_id, {
          userId: row.user_id,
          username: profile.username,
          avatarColor: profile.avatar_color,
          stories: [item],
          hasUnseen: false,
        });
      }
    }

    for (const group of groups.values()) {
      group.hasUnseen = group.stories.some((story) => !viewed.has(story.id));
    }

    // Own stories always sort first, then most-recently-posted group.
    const ordered = Array.from(groups.values()).sort((a, b) => {
      if (a.userId === selfUserId) return -1;
      if (b.userId === selfUserId) return 1;
      const aLatest = a.stories[a.stories.length - 1]?.createdAt ?? "";
      const bLatest = b.stories[b.stories.length - 1]?.createdAt ?? "";
      return bLatest.localeCompare(aLatest);
    });

    setStoryGroups(ordered);
    setIsLoading(false);
  }

  useEffect(() => {
    void loadStories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selfUserId]);

  useEffect(() => {
    const channel = supabase
      .channel("stories:active")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "stories" },
        () => {
          void loadStories();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function markSeen(userId: string) {
    setSeenUserIds((prev) => new Set(prev).add(userId));
    const rows = storyGroups.find((g) => g.userId === userId)?.stories.map((s) => ({ story_id: s.id })) ?? [];
    if (rows.length === 0) return;
    // Best effort: a failure only means the ring shows as unseen again later.
    void supabase
      .from("story_views")
      .upsert(rows, { onConflict: "story_id,viewer_id", ignoreDuplicates: true })
      .then(() => {});
  }

  const groupsWithSeenState = storyGroups.map((group) => ({
    ...group,
    hasUnseen: group.hasUnseen && !seenUserIds.has(group.userId),
  }));

  return { storyGroups: groupsWithSeenState, isLoading, markSeen };
}
