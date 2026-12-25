import { notFound } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ReportActions } from "./actions";

export default async function ModerationPage() {
  const supabase = createServerSupabaseClient();
  const { data: isModerator } = await supabase.rpc("is_moderator");
  if (!isModerator) notFound();

  const { data: reports, error } = await supabase.from("reports").select("*").eq("status", "open").order("created_at").limit(100);
  const ids = (reports ?? []).flatMap((r) => [r.reporter_id, r.reported_id]);
  const { data: people } = await supabase.from("profiles").select("id, username").in("id", ids);
  const name = (id: string) => `@${people?.find((p) => p.id === id)?.username ?? "unknown"}`;

  return (
    <main className="space-y-4 overflow-y-auto p-6">
      <h1 className="text-xl font-semibold">Open reports</h1>
      {error && <p role="alert">Could not load reports.</p>}
      {!error && !reports?.length && <p className="text-sm text-muted-foreground">Nothing to review.</p>}
      {reports?.map((r) => (
        <article key={r.id} className="space-y-2 rounded-lg border border-border p-4 text-sm">
          <p className="font-medium">{name(r.reporter_id)} reported {name(r.reported_id)}</p>
          <p className="whitespace-pre-wrap break-words">{r.reason}</p>
          <ReportActions reportId={r.id} />
        </article>
      ))}
    </main>
  );
}
