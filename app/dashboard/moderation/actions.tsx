"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function ReportActions({ reportId }: { reportId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function act(action: "dismissed" | "banned") {
    setBusy(true);
    const res = await fetch("/api/moderation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reportId, action }) });
    if (res.ok) router.refresh();
    else setError("Action failed.");
    setBusy(false);
  }

  return (
    <div className="flex items-center gap-2">
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void act("dismissed")}>Dismiss</Button>
      <Button size="sm" variant="destructive" disabled={busy} onClick={() => void act("banned")}>Ban user</Button>
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
