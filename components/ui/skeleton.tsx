import { cn } from "@/lib/utils";

/**
 * A placeholder block shown while content loads. Decorative: the wrapping
 * skeleton screen carries the accessible "Loading…" label. The pulse is
 * switched off for people who asked their system for reduced motion.
 */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-md bg-secondary motion-reduce:animate-none", className)}
      {...props}
    />
  );
}
