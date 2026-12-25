"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type State = { status: "idle" | "loading" | "ready" | "error"; bio: string };

/** Another user's public "About" text (their bio), fetched only while `enabled` (the panel is open). */
export function useContactAbout(userId: string, enabled: boolean): State {
  const [state, setState] = useState<State>({ status: "idle", bio: "" });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setState({ status: "loading", bio: "" });

    void createClient()
      .from("profiles")
      .select("bio")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        setState(error ? { status: "error", bio: "" } : { status: "ready", bio: data?.bio?.trim() ?? "" });
      });

    return () => {
      cancelled = true;
    };
  }, [userId, enabled]);

  return state;
}
