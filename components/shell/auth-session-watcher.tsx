"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { isLocalSignOutInProgress } from "@/lib/local-sign-out";

/**
 * Renders nothing. If the session ends for any reason other than this
 * tab's own log-out flow (which navigates by itself once its cleanup is
 * done) — logged out in another tab, refresh token
 * expired or revoked (e.g. after a password reset elsewhere) — send the
 * user to the login page right away instead of leaving a dead UI whose
 * every request fails.
 */
export function AuthSessionWatcher() {
  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && !isLocalSignOutInProgress()) {
        window.location.assign("/login");
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  return null;
}
