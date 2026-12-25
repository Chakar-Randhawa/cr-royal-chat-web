import { DetailPage } from "@/components/shell/detail-page";
import { NotificationSettings } from "@/components/notifications/notification-settings";

export default function NotificationSettingsPage() {
  return (
    <DetailPage
      title="Notifications"
      description="Push notifications are set up per device."
      backHref="/dashboard/settings"
      backLabel="Back to settings"
      maxWidthClass="max-w-xl"
    >
      <NotificationSettings />
    </DetailPage>
  );
}
