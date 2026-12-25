import Link from "next/link";
import { SearchIllustration } from "@/components/illustrations/illustrations";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center p-6">
      <EmptyState
        illustration={<SearchIllustration />}
        title="Page not found"
        description="That page doesn’t exist, or it was moved."
      >
        <Button asChild className="mt-1">
          <Link href="/">Back to CR Royal Chat</Link>
        </Button>
      </EmptyState>
    </main>
  );
}
