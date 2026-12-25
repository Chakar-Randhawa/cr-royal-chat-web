import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient, createAdminSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const supabase = createServerSupabaseClient();
  const result = code ? await supabase.auth.exchangeCodeForSession(code) : null;
  if (!result || result.error) return NextResponse.redirect(new URL("/login", request.url));

  // Someone may have registered this address with a password without owning
  // it. Google proves ownership, so that password and its sessions are dropped.
  const user = result.data.user;
  if (user.app_metadata.unverified_email) {
    const { error } = await createAdminSupabaseClient().auth.admin.updateUserById(user.id, {
      password: `${crypto.randomUUID()}${crypto.randomUUID()}`.slice(0, 72),
      app_metadata: { unverified_email: false },
    });
    if (error) {
      await supabase.auth.signOut();
      return NextResponse.redirect(new URL("/login", request.url));
    }
    await supabase.auth.signOut({ scope: "others" });
  }
  return NextResponse.redirect(new URL("/dashboard/chat", request.url));
}
