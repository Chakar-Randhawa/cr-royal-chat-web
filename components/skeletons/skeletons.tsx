import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Loading screens that mirror the layout of what replaces them, so the page
 * does not jump when the data arrives. Each is one live region
 * (role="status") announced once, not a stack of anonymous grey boxes.
 */

function SkeletonRegion({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-label={label} aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Widths are fixed (not random) so server and client render the same markup. */
const LINE_WIDTHS = ["w-24", "w-32", "w-20", "w-28", "w-36", "w-16"] as const;
const PREVIEW_WIDTHS = ["w-40", "w-48", "w-32", "w-44", "w-36", "w-52"] as const;

export function RoomListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <SkeletonRegion label="Loading chats" className="space-y-1">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg px-3 py-3">
          <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className={cn("h-3.5", LINE_WIDTHS[i % LINE_WIDTHS.length])} />
            <Skeleton className={cn("h-3", PREVIEW_WIDTHS[i % PREVIEW_WIDTHS.length])} />
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}

const BUBBLE_WIDTHS = ["w-40", "w-56", "w-32", "w-64", "w-48", "w-36"] as const;

export function MessageListSkeleton({ count = 7 }: { count?: number }) {
  return (
    <SkeletonRegion label="Loading messages" className="space-y-3 px-4 py-4">
      {Array.from({ length: count }, (_, i) => {
        const isOwn = i % 3 === 1;
        return (
          <div key={i} className={cn("flex", isOwn ? "justify-end" : "justify-start")}>
            <Skeleton className={cn("h-10 rounded-2xl", BUBBLE_WIDTHS[i % BUBBLE_WIDTHS.length], i % 4 === 0 && "h-16")} />
          </div>
        );
      })}
    </SkeletonRegion>
  );
}

export function StatusListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <SkeletonRegion label="Loading status updates" className="space-y-1">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-3">
          <Skeleton className="h-14 w-14 shrink-0 rounded-full" />
          <div className="space-y-2">
            <Skeleton className={cn("h-3.5", LINE_WIDTHS[i % LINE_WIDTHS.length])} />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}

export function ContactListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <SkeletonRegion label="Loading contacts" className="space-y-1">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-3">
          <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
          <Skeleton className={cn("h-3.5 flex-1", i % 2 ? "max-w-[7rem]" : "max-w-[9rem]")} />
          <Skeleton className="h-9 w-9 rounded-full" />
          <Skeleton className="h-9 w-9 rounded-full" />
        </div>
      ))}
    </SkeletonRegion>
  );
}

export function ListRowsSkeleton({ label, count = 4 }: { label: string; count?: number }) {
  return (
    <SkeletonRegion label={label} className="space-y-2">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-lg border border-border p-4">
          <Skeleton className={cn("h-4", LINE_WIDTHS[i % LINE_WIDTHS.length])} />
          <Skeleton className={cn("mt-2 h-3", PREVIEW_WIDTHS[i % PREVIEW_WIDTHS.length])} />
        </div>
      ))}
    </SkeletonRegion>
  );
}

/** A title and a few form fields — the shape of every Settings page. */
export function FormPageSkeleton({ label = "Loading", fields = 3 }: { label?: string; fields?: number }) {
  return (
    <SkeletonRegion label={label} className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-3.5 w-64 max-w-full" />
      </div>
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
      <Skeleton className="h-11 w-32" />
    </SkeletonRegion>
  );
}

export function GifGridSkeleton() {
  const heights = ["h-24", "h-32", "h-20", "h-28", "h-36", "h-24"] as const;
  return (
    <SkeletonRegion label="Loading GIFs" className="columns-2 gap-1 sm:columns-3">
      {heights.map((height, i) => (
        <Skeleton key={i} className={cn("mb-1 w-full break-inside-avoid", height)} />
      ))}
    </SkeletonRegion>
  );
}

/** What the conversation pane shows while a room is being fetched. */
export function ConversationSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-3">
        <Skeleton className="h-10 w-10 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3 w-16" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <MessageListSkeleton />
      </div>
      <div className="border-t border-border p-3">
        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
    </div>
  );
}
