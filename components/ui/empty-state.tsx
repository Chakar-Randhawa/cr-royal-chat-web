import { cn } from "@/lib/utils";

interface EmptyStateProps {
  /** One of the illustrations in components/illustrations (decorative). */
  illustration: React.ReactNode;
  title: string;
  description?: string;
  /** Optional call-to-action, e.g. a button. */
  children?: React.ReactNode;
  /** Tighter spacing for small panels (a picker, a list inside a card). */
  compact?: boolean;
  className?: string;
}

/** Illustration + title + one line of help + optional action. */
export function EmptyState({ illustration, title, description, children, compact, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "gap-2 px-4 py-6" : "gap-3 px-6 py-10", className)}>
      {illustration}
      <h2 className={cn("font-semibold", compact ? "text-sm" : "text-lg")}>{title}</h2>
      {description && <p className={cn("max-w-xs text-muted-foreground", compact ? "text-xs" : "text-sm")}>{description}</p>}
      {children}
    </div>
  );
}
