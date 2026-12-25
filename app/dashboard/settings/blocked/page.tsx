import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DetailPage } from "@/components/shell/detail-page";
import { BlockedUsersList } from "@/components/settings/blocked-users-list";

export default async function BlockedUsersPage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <DetailPage
      title="Blocked users"
      description="People you’ve blocked can’t message or call you."
      backHref="/dashboard/settings/privacy"
      backLabel="Back to privacy"
      maxWidthClass="max-w-xl"
    >
      <BlockedUsersList selfUserId={user.id} />
    </DetailPage>
  );
}
