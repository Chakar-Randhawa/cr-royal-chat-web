import { CallsIllustration } from "@/components/illustrations/illustrations";
import { EmptyDetail } from "@/components/shell/empty-detail";

export default function CallsIndexPage() {
  return (
    <EmptyDetail
      illustration={<CallsIllustration />}
      title="Calls"
      description="Choose someone from the list to start a voice or video call."
    />
  );
}
