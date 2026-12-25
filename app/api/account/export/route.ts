import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = createServerSupabaseClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: mfaOk } = await supabase.rpc("mfa_satisfied");
  if (!auth.user || !mfaOk) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data: profile, error: profileError } = await supabase.rpc("get_my_profile");
  const messages: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("sender_id", auth.user.id)
      .order("created_at")
      .range(from, from + 999);
    if (error || profileError) return NextResponse.json({ error: "export_failed" }, { status: 500 });
    messages.push(...data);
    if (data.length < 1000) break;
  }
  return NextResponse.json(
    { exportedAt: new Date().toISOString(), email: auth.user.email, profile, messages },
    { headers: { "Content-Disposition": 'attachment; filename="cr-royal-chat-data.json"', "Cache-Control": "no-store" } }
  );
}
