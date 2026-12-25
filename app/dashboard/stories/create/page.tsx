import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DetailPage } from "@/components/shell/detail-page";
import { StoryComposer } from "@/components/dashboard/story-composer";

export default async function CreateStoryPage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <DetailPage
      title="Create a status update"
      description="Visible to anyone on CR Royal Chat for 24 hours."
      backHref="/dashboard/status"
      backLabel="Back to status"
      maxWidthClass="max-w-lg"
    >
      <StoryComposer selfUserId={user.id} />
    </DetailPage>
  );
}
