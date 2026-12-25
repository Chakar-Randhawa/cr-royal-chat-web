import { redirect } from "next/navigation";
import { ReadReceiptsToggle } from "@/components/profile/read-receipts-toggle";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DetailPage } from "@/components/shell/detail-page";
import { PrivacySettings } from "@/components/settings/privacy-settings";

export default async function PrivacySettingsPage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: rows } = await supabase.rpc("get_my_profile");

  return (
    <DetailPage
      title="Privacy"
      description="Choose what other people can see about you."
      backHref="/dashboard/settings"
      backLabel="Back to settings"
      maxWidthClass="max-w-xl"
    >
      <PrivacySettings initialShowPresence={rows?.[0]?.show_presence ?? true} />
      <ReadReceiptsToggle />
    </DetailPage>
  );
}
