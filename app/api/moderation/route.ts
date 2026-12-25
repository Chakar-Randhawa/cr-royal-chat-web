import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = createServerSupabaseClient();
  const { data: isModerator } = await supabase.rpc("is_moderator");
  if (!isModerator) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (typeof body?.reportId !== "string" || (action !== "dismissed" && action !== "banned")) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const admin = createAdminSupabaseClient();
  const { data: report } = await admin.from("reports").select("reported_id").eq("id", body.reportId).single();
  if (!report) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (action === "banned") {
    const { data: staff } = await admin.from("moderators").select("user_id").eq("user_id", report.reported_id);
    if (staff?.length) return NextResponse.json({ error: "cannot_ban_moderator" }, { status: 400 });
    const { error } = await admin.auth.admin.updateUserById(report.reported_id, { ban_duration: "876000h" });
    if (error) return NextResponse.json({ error: "ban_failed" }, { status: 500 });
  }
  const { error } = await admin.from("reports").update({ status: action }).eq("id", body.reportId);
  return error ? NextResponse.json({ error: "update_failed" }, { status: 500 }) : NextResponse.json({ ok: true });
}
