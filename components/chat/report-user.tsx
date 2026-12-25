"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

export function ReportUser({ username }: { username: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const supabase = createClient();
    const { data } = await supabase.from("profiles").select("id").eq("username", username).single();
    const error = data
      ? (await supabase.from("reports").insert({ reported_id: data.id, reason: reason.trim() })).error
      : { code: "" };
    setBusy(false);
    if (!error) {
      setOpen(false);
      setStatus("Report sent.");
    } else setStatus(error.code === "23505" ? "You already have an open report for this user." : "Could not send the report.");
  }

  return (
    <div className="space-y-2">
      <Button variant="ghost" size="sm" onClick={() => setOpen(!open)}>Report @{username}</Button>
      {open && (
        <>
          <textarea value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} aria-label="Reason for report" placeholder="What happened?" className="w-full rounded-md border border-border bg-transparent p-2 text-sm" rows={3} />
          <Button size="sm" disabled={busy || reason.trim().length < 3} onClick={() => void submit()}>Send report</Button>
        </>
      )}
      {status && <p role="status" className="text-xs text-muted-foreground">{status}</p>}
    </div>
  );
}
