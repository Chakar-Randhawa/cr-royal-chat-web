import { DetailPage } from "@/components/shell/detail-page";
import { ChatPreferencesForm } from "@/components/settings/chat-preferences-form";

export default function ChatSettingsPage() {
  return (
    <DetailPage
      title="Chat"
      description="How the message box and conversations behave on this device."
      backHref="/dashboard/settings"
      backLabel="Back to settings"
      maxWidthClass="max-w-xl"
    >
      <ChatPreferencesForm />
    </DetailPage>
  );
}
