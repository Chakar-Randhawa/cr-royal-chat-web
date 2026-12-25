"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** The signed-in user's reciprocal privacy choices (defaults: both on). */
export function useMyPrivacy() {
  const [privacy, setPrivacy] = useState({ showPresence: true, readReceipts: true });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data } = await supabase
        .from("profiles")
        .select("show_presence, read_receipts_enabled")
        .eq("id", auth.user.id)
        .single();
      if (data && !cancelled) {
        setPrivacy({ showPresence: data.show_presence, readReceipts: data.read_receipts_enabled });
      }
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return privacy;
}
