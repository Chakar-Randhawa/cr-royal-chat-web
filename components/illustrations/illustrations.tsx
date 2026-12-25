/**
 * Small original illustrations for empty states. They are drawn with the
 * theme's colour tokens (fill-primary, fill-secondary …) rather than fixed
 * colours, so they look right in all three themes without three versions.
 * Decorative only: the text next to them carries the meaning.
 */

type SvgProps = { className?: string };

function Frame({ className, children }: SvgProps & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 200 140" fill="none" aria-hidden className={className ?? "h-32 w-auto"} xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="100" cy="126" rx="62" ry="7" className="fill-muted" opacity=".6" />
      {children}
    </svg>
  );
}

/** Two overlapping speech bubbles — "no chats yet". */
export function ChatsIllustration(props: SvgProps) {
  return (
    <Frame {...props}>
      <rect x="22" y="20" width="106" height="60" rx="18" className="fill-primary" />
      <path d="M44 78 L34 100 L66 80Z" className="fill-primary" />
      <rect x="40" y="38" width="56" height="7" rx="3.5" className="fill-primary-foreground" opacity=".9" />
      <rect x="40" y="53" width="72" height="7" rx="3.5" className="fill-primary-foreground" opacity=".55" />
      <rect x="74" y="52" width="104" height="58" rx="18" className="fill-secondary stroke-border" strokeWidth="2" />
      <path d="M150 108 L162 126 L132 109Z" className="fill-secondary stroke-border" strokeWidth="2" strokeLinejoin="round" />
      <rect x="92" y="70" width="60" height="7" rx="3.5" className="fill-muted-foreground" opacity=".6" />
      <rect x="92" y="85" width="40" height="7" rx="3.5" className="fill-muted-foreground" opacity=".35" />
    </Frame>
  );
}

/** One bubble with a waving hand — "say hello". */
export function MessagesIllustration(props: SvgProps) {
  return (
    <Frame {...props}>
      <rect x="38" y="24" width="124" height="68" rx="22" className="fill-secondary stroke-border" strokeWidth="2" />
      <path d="M70 90 L60 112 L94 92Z" className="fill-secondary stroke-border" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="78" cy="58" r="7" className="fill-primary" />
      <circle cx="100" cy="58" r="7" className="fill-primary" opacity=".7" />
      <circle cx="122" cy="58" r="7" className="fill-primary" opacity=".4" />
      <path d="M148 18 q8 -10 14 0 M156 8 q8 -8 12 2" className="stroke-primary" strokeWidth="3" strokeLinecap="round" />
    </Frame>
  );
}

/** A ring with a dashed edge — "no status updates". */
export function StatusIllustration(props: SvgProps) {
  return (
    <Frame {...props}>
      <circle cx="100" cy="64" r="46" className="stroke-primary" strokeWidth="5" strokeDasharray="14 9" strokeLinecap="round" />
      <circle cx="100" cy="64" r="32" className="fill-secondary stroke-border" strokeWidth="2" />
      <circle cx="100" cy="54" r="10" className="fill-muted-foreground" opacity=".55" />
      <path d="M78 84 q22 -22 44 0" className="fill-muted-foreground" opacity=".55" />
      <circle cx="146" cy="104" r="14" className="fill-primary" />
      <path d="M146 97 v14 M139 104 h14" className="stroke-primary-foreground" strokeWidth="3.5" strokeLinecap="round" />
    </Frame>
  );
}

/** A phone handset with sound waves — "no calls". */
export function CallsIllustration(props: SvgProps) {
  return (
    <Frame {...props}>
      <rect x="70" y="14" width="60" height="100" rx="14" className="fill-secondary stroke-border" strokeWidth="2" />
      <rect x="86" y="22" width="28" height="5" rx="2.5" className="fill-muted-foreground" opacity=".4" />
      <circle cx="100" cy="84" r="16" className="fill-primary" />
      <path d="M94 80 c0 8 6 14 14 14 l2 -6 -6 -3 -3 3 c-2 -1 -4 -3 -5 -5 l3 -3 -3 -6Z" className="fill-primary-foreground" />
      <path d="M142 46 q10 12 0 24 M150 38 q16 20 0 40" className="stroke-primary" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M58 46 q-10 12 0 24 M50 38 q-16 20 0 40" className="stroke-primary" strokeWidth="3.5" strokeLinecap="round" opacity=".55" />
    </Frame>
  );
}

/** A magnifier over empty results — "nothing found". */
export function SearchIllustration(props: SvgProps) {
  return (
    <Frame {...props}>
      <rect x="40" y="26" width="92" height="12" rx="6" className="fill-secondary" />
      <rect x="40" y="48" width="70" height="12" rx="6" className="fill-secondary" opacity=".7" />
      <rect x="40" y="70" width="82" height="12" rx="6" className="fill-secondary" opacity=".45" />
      <circle cx="130" cy="78" r="26" className="fill-background stroke-primary" strokeWidth="6" />
      <path d="M149 98 L168 118" className="stroke-primary" strokeWidth="8" strokeLinecap="round" />
      <path d="M121 78 h18" className="stroke-muted-foreground" strokeWidth="4" strokeLinecap="round" opacity=".6" />
    </Frame>
  );
}

/** A lightning-bolt chip — "no quick replies". */
export function RepliesIllustration(props: SvgProps) {
  return (
    <Frame {...props}>
      <rect x="34" y="32" width="132" height="34" rx="17" className="fill-secondary stroke-border" strokeWidth="2" />
      <rect x="50" y="46" width="64" height="7" rx="3.5" className="fill-muted-foreground" opacity=".5" />
      <rect x="52" y="78" width="96" height="30" rx="15" className="fill-primary" />
      <path d="M104 84 l-8 12 h8 l-4 10 12 -14 h-8 l4 -8Z" className="fill-primary-foreground" />
    </Frame>
  );
}

/** A shield with a tick — "nobody blocked". */
export function ShieldIllustration(props: SvgProps) {
  return (
    <Frame {...props}>
      <path d="M100 14 L152 32 V68 C152 94 130 110 100 120 C70 110 48 94 48 68 V32Z" className="fill-secondary stroke-border" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M100 26 L140 40 V68 C140 88 124 100 100 108 C76 100 60 88 60 68 V40Z" className="fill-primary" opacity=".9" />
      <path d="M82 68 l14 14 26 -28" className="stroke-primary-foreground" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </Frame>
  );
}

/** A frame with a play triangle — "no GIFs". */
export function GifIllustration(props: SvgProps) {
  return (
    <Frame {...props}>
      <rect x="44" y="24" width="112" height="76" rx="14" className="fill-secondary stroke-border" strokeWidth="2" />
      <circle cx="100" cy="62" r="20" className="fill-primary" />
      <path d="M94 52 l18 10 -18 10Z" className="fill-primary-foreground" />
      <rect x="58" y="108" width="84" height="6" rx="3" className="fill-muted-foreground" opacity=".35" />
    </Frame>
  );
}

/** A warning triangle on a cracked card — "something went wrong". */
export function ErrorIllustration(props: SvgProps) {
  return (
    <Frame {...props}>
      <rect x="40" y="22" width="120" height="84" rx="16" className="fill-secondary stroke-border" strokeWidth="2" />
      <path d="M100 38 L132 92 H68Z" className="fill-destructive" strokeLinejoin="round" stroke="hsl(var(--destructive))" strokeWidth="6" />
      <path d="M100 56 v18" className="stroke-destructive-foreground" strokeWidth="6" strokeLinecap="round" />
      <circle cx="100" cy="83" r="3.6" className="fill-destructive-foreground" />
    </Frame>
  );
}
