"use client";

import { ErrorView } from "@/components/error-view";

// Inside the dashboard the app shell (rail and list) stays on screen; only this pane shows the error.
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView error={error} reset={reset} variant="pane" />;
}
