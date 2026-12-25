import { DetailPage } from "@/components/shell/detail-page";
import { ThemePicker } from "@/components/theme/theme-picker";

export default function AppearanceSettingsPage() {
  return (
    <DetailPage
      title="Appearance"
      description="Your theme is saved to your account and follows you across devices."
      backHref="/dashboard/settings"
      backLabel="Back to settings"
      maxWidthClass="max-w-xl"
    >
      <ThemePicker />
    </DetailPage>
  );
}
