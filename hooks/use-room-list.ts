"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { mapRoomListRows, type RoomListItemData, type RoomListRow } from "@/lib/room-list";

/** Bursts of realtime events (a flurry of messages) collapse into one refetch. */
const REFETCH_DEBOUNCE_MS = 250;

interface UseRoomListResult {
  rooms: RoomListItemData[];
  /** True until the very first fetch settles (success or failure). */
  isLoading: boolean;
  /** True when the latest fetch failed; the previous list is kept on screen. */
  hasError: boolean;
  refresh: () => void;
}

/**
 * The signed-in user's conversations, kept live.
 *
 * Fetches through the `get_my_room_list` RPC and refetches (debounced)
 * whenever a message changes, a room is added, the tab becomes visible
 * again or the network comes back — so the list stays correct even if
 * a realtime event was missed while the tab was in the background.
 */
export function useRoomList(selfUserId: string): UseRoomListResult {
  const [rooms, setRooms] = useState<RoomListItemData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  // Latest-request-wins: a slow earlier response must never overwrite
  // a newer one.
  const requestCounter = useRef(0);
  const isMounted = useRef(true);
  const refetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchRooms = useCallback(async () => {
    const requestId = ++requestCounter.current;
    const supabase = createClient();
    const { data, error } = await supabase.rpc("get_my_room_list");

    if (!isMounted.current || requestId !== requestCounter.current) return;

    if (error || !data) {
      setHasError(true);
    } else {
      setRooms(mapRoomListRows(data as RoomListRow[], selfUserId));
      setHasError(false);
    }
    setIsLoading(false);
  }, [selfUserId]);

  const scheduleRefetch = useCallback(() => {
    if (refetchTimer.current) clearTimeout(refetchTimer.current);
    refetchTimer.current = setTimeout(() => {
      refetchTimer.current = null;
      void fetchRooms();
    }, REFETCH_DEBOUNCE_MS);
  }, [fetchRooms]);

  useEffect(() => {
    isMounted.current = true;
    void fetchRooms();

    const supabase = createClient();
    const channel = supabase
      .channel(`room-list:${selfUserId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, scheduleRefetch)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "room_participants", filter: `user_id=eq.${selfUserId}` },
        scheduleRefetch
      )
      .subscribe();

    function handleVisibility() {
      if (document.visibilityState === "visible") scheduleRefetch();
    }
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", scheduleRefetch);

    return () => {
      isMounted.current = false;
      if (refetchTimer.current) clearTimeout(refetchTimer.current);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", scheduleRefetch);
      void supabase.removeChannel(channel);
    };
  }, [selfUserId, fetchRooms, scheduleRefetch]);

  const refresh = useCallback(() => {
    void fetchRooms();
  }, [fetchRooms]);

  return { rooms, isLoading, hasError, refresh };
}
