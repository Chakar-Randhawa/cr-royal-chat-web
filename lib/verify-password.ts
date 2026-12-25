import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/** The signed-in user, only if 2FA is satisfied and the password is right. */
export async function verifyPassword(password: unknown) {
  if (typeof password !== "string" || !password) return null;
  const supabase = createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return null;
  const { data: mfaOk } = await supabase.rpc("mfa_satisfied");
  if (!mfaOk) return null;
  // Google accounts have no password of their own: they confirm with their email.
  const providers: unknown = data.user.app_metadata.providers;
  if (Array.isArray(providers) && providers.includes("google") && password === data.user.email) return data.user;
  // Separate client so the check does not replace the current session.
  const probe = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });
  const { error } = await probe.auth.signInWithPassword({ email: data.user.email, password });
  return error ? null : data.user;
}
