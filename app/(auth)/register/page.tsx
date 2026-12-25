import { GoogleButton } from "@/components/auth/google-button";
import { RegisterForm } from "@/components/auth/register-form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export default async function RegisterPage() {
  // Someone who is already signed in AND finished onboarding has no
  // business here. (A signed-in user who has NOT finished onboarding
  // must still reach the flow — that is how they complete it.)
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarding_completed_at")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.onboarding_completed_at) {
      redirect("/dashboard");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">CR Royal Chat</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create your private, premium account.
          </p>
        </div>
        <RegisterForm />
        <GoogleButton />
        <p className="mt-6 text-center text-xs text-muted-foreground">
          By signing up you agree to the <Link href="/terms" className="underline">Terms</Link> and{" "}
          <Link href="/privacy" className="underline">Privacy Policy</Link>.
        </p>
      </div>
    </main>
  );
}
