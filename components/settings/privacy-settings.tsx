"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, ShieldOff } from "lucide-react";
import { SwitchRow } from "@/components/ui/switch-row";
import { createClient } from "@/lib/supabase/client";

export function PrivacySettings({ initialShowPresence }: { initialShowPresence: boolean }) {
  const router = useRouter();
  const [showPresence, setShowPresence] = useState(initialShowPresence);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(next: boolean) {
    setError(null);
    setShowPresence(next); // optimistic; undone below if the server refuses
    setIsSaving(true);

    const { error: rpcError } = await createClient().rpc("set_presence_visibility", { p_visible: next });
    setIsSaving(false);

    if (rpcError) {
      setShowPresence(!next);
      setError("Couldn’t save that. Check your connection and try again.");
      return;
    }
    // The shell reads this setting on the server; refresh so the live
    // connection starts (or stops) announcing you right away.
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <SwitchRow
          label="Show when I’m online"
          description="When off, nobody sees that you’re online or when you were last seen. You can still see others."
          checked={showPresence}
          onCheckedChange={(next) => void handleChange(next)}
          disabled={isSaving}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </section>

      <section>
        <Link
          href="/dashboard/settings/blocked"
          className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-secondary"
        >
          <ShieldOff className="h-5 w-5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Blocked users</span>
            <span className="block text-xs text-muted-foreground">See who you’ve blocked, and unblock them.</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      </section>
    </div>
  );
}
