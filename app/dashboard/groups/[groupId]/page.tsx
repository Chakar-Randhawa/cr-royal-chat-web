import { notFound, redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { GroupChat } from "@/components/groups/group-chat";

export default async function GroupPage({ params }: { params: { groupId: string } }) {
  const supabase = createServerSupabaseClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data: group } = await supabase.from("groups").select("name").eq("id", params.groupId).maybeSingle();
  if (!group) notFound();
  return <GroupChat key={params.groupId} groupId={params.groupId} name={group.name} selfUserId={auth.user.id} />;
}
