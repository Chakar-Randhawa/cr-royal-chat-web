"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

export function GoogleButton() {
  const [error, setError] = useState("");

  async function start() {
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setError("Google sign-in is not available right now.");
  }

  return (
    <div className="mt-4">
      <Button type="button" variant="outline" className="w-full" onClick={() => void start()}>Continue with Google</Button>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  );
}
