import { NextResponse, type NextRequest } from "next/server";
import {
  createAdminSupabaseClient,
  createServerSupabaseClient,
  createStatelessAnonSupabaseClient,
} from "@/lib/supabase/server";
import { changePasswordApiSchema } from "@/lib/validations";
import { extractClientIp } from "@/lib/geolocation";

/**
 * Changes the signed-in user's password.
 *
 * The CURRENT password is required even though the caller is signed in:
 * a session left open on a borrowed or stolen device must not be enough to
 * take over the account. It is checked with a throw-away client so the real
 * session is untouched. Guesses are limited per user and per IP. A
 * successful change signs every OTHER device out.
 */
export async function POST(request: NextRequest) {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = changePasswordApiSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const { currentPassword, newPassword } = parsed.data;

  const admin = createAdminSupabaseClient();
  const clientIp = extractClientIp(request.headers);

  const [{ data: withinUserLimit }, { data: withinIpLimit }] = await Promise.all([
    admin.rpc("check_rate_limit", {
      p_bucket: "password_change_user",
      p_identifier: user.id,
      p_max_attempts: 5,
      p_window: "10 minutes",
    }),
    admin.rpc("check_rate_limit", {
      p_bucket: "password_change_ip",
      p_identifier: clientIp ?? "unknown",
      p_max_attempts: 20,
      p_window: "10 minutes",
    }),
  ]);

  if (!withinUserLimit || !withinIpLimit) {
    return NextResponse.json(
      { error: "rate_limited", message: "Too many attempts. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  // Is the current password right? Checked on a client that keeps no session.
  const verifier = createStatelessAnonSupabaseClient();
  const { data: check, error: checkError } = await verifier.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });

  if (checkError || !check.session) {
    return NextResponse.json({ error: "invalid_current_password" }, { status: 400 });
  }

  // That check opened a session of its own; close it again so every attempt
  // does not leave one behind. Best effort.
  try {
    await admin.auth.admin.signOut(check.session.access_token, "local");
  } catch {
    // Nothing useful to do; the password check itself already succeeded.
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(user.id, { password: newPassword });
  if (updateError) {
    const isWeak = updateError.code === "weak_password";
    return NextResponse.json({ error: isWeak ? "weak_password" : "change_failed" }, { status: isWeak ? 400 : 500 });
  }

  // Sign out every other device, keeping this one.
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session) await admin.auth.admin.signOut(session.access_token, "others");
  } catch {
    // The password is already changed; failing to revoke must not report failure.
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
