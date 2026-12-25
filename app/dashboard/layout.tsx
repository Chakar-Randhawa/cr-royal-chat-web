import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { AblyProvider } from "@/components/realtime/ably-provider";
import { CallingProvider } from "@/context/calling-context";
import { IncomingCallModal } from "@/components/chat/incoming-call-modal";
import { VideoCallStage } from "@/components/chat/video-call-stage";
import { AppShell } from "@/components/shell/app-shell";
import { ThemeSync } from "@/components/theme/theme-sync";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // get_my_profile() rather than a table query: it is the only way to read
  // the caller's private columns (see migration 0016).
  const { data: profileRows } = await supabase.rpc("get_my_profile");
  const profile = profileRows?.[0] ?? null;

  if (profile?.username.startsWith("pending_")) {
    redirect("/welcome");
  }

  // The profile row is created during registration. If it is somehow
  // missing, render with neutral placeholders rather than redirecting —
  // /login bounces signed-in users straight back here, which would loop.
  const username = profile?.username ?? "you";
  const avatarColor = profile?.avatar_color ?? "#7C3AED";

  return (
    <AblyProvider userId={user.id} showPresence={profile?.show_presence ?? true}>
      <CallingProvider selfUserId={user.id}>
        {profile && <ThemeSync serverTheme={profile.theme} />}
        <AppShell selfUserId={user.id} selfUsername={username} selfAvatarColor={avatarColor}>
          {children}
        </AppShell>
        <IncomingCallModal />
        <VideoCallStage />
      </CallingProvider>
    </AblyProvider>
  );
}
