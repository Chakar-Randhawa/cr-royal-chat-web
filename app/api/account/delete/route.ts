import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { verifyPassword } from "@/lib/verify-password";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const user = await verifyPassword(body?.password);
  if (!user) return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  const admin = createAdminSupabaseClient();
  const failed = () => NextResponse.json({ error: "Could not delete the account. Try again." }, { status: 500 });

  // Files first: once the user is gone nobody could retry their removal.
  const { data: buckets, error: bucketError } = await admin.storage.listBuckets();
  if (bucketError) return failed();
  for (const bucket of buckets) {
    const files = admin.storage.from(bucket.name);
    for (;;) {
      const { data, error } = await files.list(user.id, { limit: 100 });
      if (error) return failed();
      if (!data.length) break;
      const { data: removed, error: removeError } = await files.remove(data.map((f) => `${user.id}/${f.name}`));
      if (removeError || !removed.length) return failed();
    }
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  return error ? failed() : NextResponse.json({ ok: true });
}
