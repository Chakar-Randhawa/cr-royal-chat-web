import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DetailPage } from "@/components/shell/detail-page";
import { QuickReplyManager } from "@/components/quick-replies/quick-reply-manager";

export default async function QuickRepliesPage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <DetailPage
      title="Quick replies"
      description="Type “/” followed by a shortcut in any chat to insert the matching response."
      backHref="/dashboard/settings"
      backLabel="Back to settings"
    >
      <QuickReplyManager selfUserId={user.id} />
    </DetailPage>
  );
}
