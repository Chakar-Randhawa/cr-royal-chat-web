import { FormPageSkeleton } from "@/components/skeletons/skeletons";

/** What a Settings-style page shows while its server data loads (matches DetailPage's frame). */
export function DetailPageLoading({ label }: { label: string }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-2xl px-4 py-6 md:py-10">
        <FormPageSkeleton label={label} />
      </div>
    </div>
  );
}
