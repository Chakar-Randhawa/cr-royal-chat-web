import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DetailPage } from "@/components/shell/detail-page";
import { AccountSecurity } from "@/components/settings/account-security";
import { ChangePasswordForm } from "@/components/settings/change-password-form";

export default async function AccountSettingsPage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: rows } = await supabase.rpc("get_my_profile");
  const profile = rows?.[0];

  return (
    <DetailPage
      title="Account"
      description="Your sign-in details."
      backHref="/dashboard/settings"
      backLabel="Back to settings"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-8">
        <section className="space-y-1">
          <h2 className="text-sm font-medium">Email</h2>
          <p className="rounded-lg border border-border bg-card px-4 py-3 text-sm">{profile?.display_email ?? user.email}</p>
          <p className="text-xs text-muted-foreground">Only you can see this. Changing your email isn’t supported yet.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-medium">Change password</h2>
          <ChangePasswordForm />
        </section>
      </div>
      <AccountSecurity />
    </DetailPage>
  );
}
