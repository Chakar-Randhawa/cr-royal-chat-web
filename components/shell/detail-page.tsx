import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface DetailPageProps {
  title: string;
  description?: string;
  /** Where the phone-only back arrow goes (the section's list). */
  backHref: string;
  /** Accessible name of the back link, e.g. "Back to settings". */
  backLabel: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Frame for every non-chat detail screen. The back arrow only exists
 * on phones — on wider screens the list pane is already beside the
 * page, so there is nothing to go back to.
 */
export function DetailPage({
  title,
  description,
  backHref,
  backLabel,
  maxWidthClass = "max-w-2xl",
  children,
}: DetailPageProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-border bg-card px-4 py-3 md:hidden">
        <Link href={backHref} aria-label={backLabel} className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <span className="text-sm font-semibold">{title}</span>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={`mx-auto w-full px-4 py-6 md:py-10 ${maxWidthClass}`}>
          <h1 className="hidden text-2xl font-semibold tracking-tight md:block">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground md:mb-6">{description}</p>}
          <div className={description ? "mt-6 md:mt-0" : "md:mt-6"}>{children}</div>
        </div>
      </div>
    </div>
  );
}
