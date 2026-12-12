// The Layered by Cakes by Emily logo: the tiered monogram (a three-tier cake
// with an "E" for Emily inside a gold ring) and the stacked wordmark.

const GOLD = "#C9A24F";
const BLUSH = "#F2C4CE";
const ROSE = "#B4506E";
const PLUM = "#2E2027";
const PAPER = "#FBF7F4";

interface MarkProps {
  size?: number;
  /** "light" sits on paper; "dark" sits on plum. */
  tone?: "light" | "dark";
  /** Draw the gold ring around the cake. */
  ring?: boolean;
  className?: string;
  title?: string;
}

export function LogoMark({ size = 48, tone = "light", ring = true, className, title }: MarkProps) {
  const board = tone === "dark" ? PAPER : PLUM;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 132 132"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-testid="logo-mark"
    >
      {ring && <circle cx="66" cy="66" r="62" fill="none" stroke={GOLD} strokeWidth={tone === "dark" ? 3 : 2.5} />}
      <rect x="46" y="34" width="40" height="22" rx="4" fill={BLUSH} />
      <rect x="34" y="58" width="64" height="26" rx="4" fill={ROSE} />
      <rect x="26" y="86" width="80" height="12" rx="6" fill={board} />
      <text x="66" y="77" textAnchor="middle" fontFamily="var(--font-bodoni), Georgia, serif" fontSize="22" fontWeight="600" fill={PAPER}>
        E
      </text>
      <circle cx="66" cy="27" r="4" fill={GOLD} />
    </svg>
  );
}

interface WordmarkProps {
  tone?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
}

const WORD_SIZES = {
  sm: { word: "text-2xl", sub: "mt-1 text-[9px] tracking-[0.32em]" },
  md: { word: "text-4xl", sub: "mt-2 text-[11px] tracking-[0.36em]" },
  lg: { word: "text-6xl sm:text-7xl", sub: "mt-4 text-xs sm:text-sm tracking-[0.4em]" },
};

export function Wordmark({ tone = "light", size = "sm", className = "" }: WordmarkProps) {
  const s = WORD_SIZES[size];
  return (
    <span className={`inline-flex flex-col items-center leading-none ${className}`} data-testid="wordmark">
      <span className={`font-serif ${s.word} ${tone === "dark" ? "text-paper" : "text-plum"}`}>Layered</span>
      <span className={`pl-[0.36em] ${s.sub} ${tone === "dark" ? "text-blush-logo" : "text-rose"}`}>cakes by emily</span>
    </span>
  );
}

/** Mark and wordmark side by side, for the header. */
export function LogoLockup({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <span className="inline-flex items-center gap-2.5" aria-label="Layered by Cakes by Emily">
      <LogoMark size={40} tone={tone} />
      <Wordmark tone={tone} size="sm" />
    </span>
  );
}

/** A thin ornament from the logo: a gold dot between two short rules. */
export function GoldOrnament({ className = "" }: { className?: string }) {
  return (
    <span className={`flex items-center justify-center gap-2 ${className}`} aria-hidden="true">
      <span className="h-px w-10 bg-gold-bright/60" />
      <span className="h-1.5 w-1.5 rounded-full bg-gold-bright" />
      <span className="h-px w-10 bg-gold-bright/60" />
    </span>
  );
}

/** The three tier colours as a slim divider band. */
export function TierStripe({ className = "" }: { className?: string }) {
  return (
    <div className={`flex h-1.5 w-full ${className}`} aria-hidden="true" data-testid="tier-stripe">
      <span className="flex-1 bg-blush-logo" />
      <span className="flex-1 bg-rose" />
      <span className="flex-1 bg-plum" />
    </div>
  );
}
