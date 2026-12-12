import Link from "next/link";
import { BUSINESS } from "@/lib/config";
import { LogoLockup, LogoMark, TierStripe, Wordmark } from "@/components/Logo";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2.5">
        <Link href="/" aria-label={`${BUSINESS.name}, home`} data-testid="header-logo">
          <LogoLockup />
        </Link>
        <nav className="flex items-center gap-4 text-sm" aria-label="Main">
          <Link href="/cakes" className="hidden sm:inline hover:text-rose">
            Gallery
          </Link>
          <Link href="/boxes" className="hidden lg:inline hover:text-rose">
            Seasonal boxes
          </Link>
          <Link href="/classes" className="hidden md:inline hover:text-rose">
            Classes
          </Link>
          <Link href="/vouchers" className="hidden lg:inline hover:text-rose">
            Gift vouchers
          </Link>
          <Link href="/order" className="btn btn-primary !py-2 !px-4 text-sm">
            Design your cake
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-plum text-paper">
      <TierStripe />
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 px-4 py-10 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4" data-testid="footer-logo">
          <LogoMark size={56} tone="dark" />
          <div className="flex flex-col items-start gap-2">
            <Wordmark tone="dark" size="sm" className="!items-start" />
            <p className="text-paper/70">
              Custom celebration cakes · {BUSINESS.suburb}
              <br />
              <a className="underline hover:text-blush-logo" href={`https://instagram.com/${BUSINESS.instagram}`} rel="noopener noreferrer" target="_blank">
                @{BUSINESS.instagram}
              </a>
            </p>
          </div>
        </div>
        <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-paper/85" aria-label="Footer">
          <Link href="/cakes" className="hover:text-blush-logo">
            Gallery
          </Link>
          <Link href="/boxes" className="hover:text-blush-logo">
            Seasonal boxes
          </Link>
          <Link href="/vouchers" className="hover:text-blush-logo">
            Gift vouchers
          </Link>
          <Link href="/classes" className="hover:text-blush-logo">
            Classes
          </Link>
          <Link href="/corporate" className="hover:text-blush-logo">
            Corporate
          </Link>
          <Link href="/terms" className="hover:text-blush-logo">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-blush-logo">
            Privacy
          </Link>
        </nav>
      </div>
    </footer>
  );
}
