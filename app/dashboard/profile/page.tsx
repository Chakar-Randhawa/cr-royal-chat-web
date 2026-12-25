import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DetailPage } from "@/components/shell/detail-page";
import { ProfileForm } from "@/components/profile/profile-form";
import { AiBusinessModeForm } from "@/components/profile/ai-business-mode-form";

import { PhotoAndNameForm } from "@/components/profile/photo-and-name-form";

export default async function ProfilePage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // The email and AI notes are private columns: only get_my_profile() returns them (migration 0016).
  const { data: profileRows } = await supabase.rpc("get_my_profile");
  const profile = profileRows?.[0] ?? null;

  if (!profile) {
    redirect("/login");
  }

  if (!profile.onboarding_completed_at) {
    redirect("/register");
  }

  return (
    <DetailPage title="Your profile" backHref="/dashboard/settings" backLabel="Back to settings">
      <div className="space-y-6">
        <PhotoAndNameForm username={profile.username} />
        <ProfileForm
          username={profile.username}
          displayEmail={profile.display_email}
          initialBio={profile.bio}
          initialAvatarColor={profile.avatar_color}
        />

        <AiBusinessModeForm
          initialEnabled={profile.ai_business_mode_enabled}
          initialContext={profile.ai_business_context}
        />
      </div>
    </DetailPage>
  );
}
