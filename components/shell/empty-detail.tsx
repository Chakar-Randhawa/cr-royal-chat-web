import type { LucideIcon } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Shown in the detail pane on wide screens when nothing is selected.
 * Give it an `illustration` (preferred) or, for a quiet placeholder, a plain `icon`.
 */
export function EmptyDetail({
  icon: Icon,
  illustration,
  title,
  description,
  children,
}: {
  icon?: LucideIcon;
  illustration?: React.ReactNode;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  const art =
    illustration ??
    (Icon ? (
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
        <Icon className="h-7 w-7 text-muted-foreground" />
      </div>
    ) : null);

  return (
    <div className="flex flex-1 items-center justify-center">
      <EmptyState illustration={art} title={title} description={description}>
        {children}
      </EmptyState>
    </div>
  );
}
