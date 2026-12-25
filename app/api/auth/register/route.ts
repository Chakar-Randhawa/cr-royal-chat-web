import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient, createAdminSupabaseClient } from "@/lib/supabase/server";
import { extractClientIp } from "@/lib/geolocation";

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
  username: z.string().trim().regex(/^(?!pending_)[a-zA-Z0-9_]{3,20}$/i),
});

const fail = (message: string, status: number) => NextResponse.json({ message }, { status });

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Use a valid email, 8+ character password and 3–20 letter username.", 400);
  const { email, password, username } = parsed.data;

  const admin = createAdminSupabaseClient();
  const { data: allowed } = await admin.rpc("check_rate_limit", {
    p_bucket: "register_ip",
    p_identifier: extractClientIp(request.headers) ?? "unknown",
    p_max_attempts: 8,
    p_window: "1 hour",
  });
  if (!allowed) return fail("Too many signup attempts. Try again later.", 429);

  const { data: taken } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (taken) return fail("That username is taken.", 409);

  // Turn on once custom SMTP is set up in Supabase: sends a confirmation link.
  if (process.env.REQUIRE_EMAIL_VERIFY === "true") {
    const { data, error } = await createServerSupabaseClient().auth.signUp({
      email,
      password,
      options: { data: { username }, emailRedirectTo: `${request.nextUrl.origin}/auth/callback` },
    });
    if (error || !data.user) return fail("Could not send the confirmation email. Try again later.", 500);
    return NextResponse.json({ ok: true, confirmEmail: true });
  }

  // The address is not verified; the flag lets Google sign-in reclaim it safely.
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username },
    app_metadata: { unverified_email: true },
  });
  if (error) {
    const exists = /already/i.test(error.message);
    return fail(exists ? "That email is already registered." : "Could not create the account.", exists ? 409 : 500);
  }

  const signIn = await createServerSupabaseClient().auth.signInWithPassword({ email, password });
  return signIn.error ? fail("Account created. Please log in.", 401) : NextResponse.json({ ok: true });
}
