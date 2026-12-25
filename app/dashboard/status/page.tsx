import Link from "next/link";
import { StatusIllustration } from "@/components/illustrations/illustrations";
import { EmptyDetail } from "@/components/shell/empty-detail";
import { Button } from "@/components/ui/button";

export default function StatusIndexPage() {
  return (
    <EmptyDetail
      illustration={<StatusIllustration />}
      title="Status updates"
      description="Share a photo or video that disappears after 24 hours, or open an update from the list."
    >
      <Button asChild size="sm">
        <Link href="/dashboard/stories/create">Add status update</Link>
      </Button>
    </EmptyDetail>
  );
}
