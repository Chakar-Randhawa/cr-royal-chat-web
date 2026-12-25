import { Settings } from "lucide-react";
import { EmptyDetail } from "@/components/shell/empty-detail";

export default function SettingsIndexPage() {
  return (
    <EmptyDetail
      icon={Settings}
      title="Settings"
      description="Choose a setting from the list to change it."
    />
  );
}
