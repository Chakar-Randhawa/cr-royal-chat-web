"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function ReadReceiptsToggle() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [userId, setUserId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data } = await supabase.from("profiles").select("read_receipts_enabled").eq("id", auth.user.id).single();
      setUserId(auth.user.id);
      if (data) setEnabled(data.read_receipts_enabled);
    })();
  }, []);

  async function toggle(next: boolean) {
    setEnabled(next);
    const { error } = await createClient().from("profiles").update({ read_receipts_enabled: next }).eq("id", userId);
    if (error) setEnabled(!next);
    setError(error ? "Could not save. Please try again." : "");
  }

  return (
    <div className="space-y-1">
      <label className="flex items-center justify-between gap-4 text-sm font-medium">
        Read receipts
        <input type="checkbox" checked={enabled ?? true} disabled={enabled === null} onChange={(e) => void toggle(e.target.checked)} />
      </label>
      <p className="text-xs text-muted-foreground">When off, you don’t send read receipts and you don’t see other people’s.</p>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
