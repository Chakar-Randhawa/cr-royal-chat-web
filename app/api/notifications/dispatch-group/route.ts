import { NextResponse } from "next/server";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { sendPushNotification } from "@/lib/push/server";

export async function POST(request: Request) {
  const supabase = createServerSupabaseClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: mfaOk } = await supabase.rpc("mfa_satisfied");
  if (!auth.user || !mfaOk) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.messageId !== "string") return NextResponse.json({ error: "validation_error" }, { status: 400 });

  const admin = createAdminSupabaseClient();
  // Claiming the row first means each message notifies at most once.
  const { data: message } = await admin
    .from("group_messages")
    .update({ notified_at: new Date().toISOString() })
    .eq("id", body.messageId)
    .eq("sender_id", auth.user.id)
    .is("notified_at", null)
    .select("group_id, content")
    .maybeSingle();
  if (!message) return NextResponse.json({ ok: true, skipped: true });

  const [{ data: group }, { data: sender }, { data: members }, { data: blockers }] = await Promise.all([
    admin.from("groups").select("name").eq("id", message.group_id).single(),
    admin.from("profiles").select("username").eq("id", auth.user.id).single(),
    admin.from("group_members").select("user_id").eq("group_id", message.group_id).neq("user_id", auth.user.id).eq("is_muted", false),
    admin.from("blocked_users").select("blocker_id").eq("blocked_id", auth.user.id),
  ]);
  const blocked = new Set((blockers ?? []).map((b) => b.blocker_id));
  const recipients = (members ?? []).map((m) => m.user_id).filter((id) => !blocked.has(id));
  if (!group || !sender || !recipients.length) return NextResponse.json({ ok: true, skipped: true });

  const { data: subscriptions } = await admin
    .from("user_subscriptions")
    .select("id, endpoint, p256dh, auth_key")
    .in("user_id", recipients);

  const expired: string[] = [];
  await Promise.all(
    (subscriptions ?? []).map(async (sub) => {
      const result = await sendPushNotification(
        { endpoint: sub.endpoint, p256dh: sub.p256dh, authKey: sub.auth_key },
        {
          title: `@${sender.username} in ${group.name}`,
          body: message.content.slice(0, 120) || "📎 Sent an attachment",
          url: `/dashboard/groups/${message.group_id}`,
          tag: `group-${message.group_id}`,
        }
      );
      if (result.status === "expired") expired.push(sub.id);
    })
  );
  if (expired.length) await admin.from("user_subscriptions").delete().in("id", expired);
  return NextResponse.json({ ok: true });
}
