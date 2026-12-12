import type { Metadata } from "next";
import Link from "next/link";
import { GalleryGrid } from "@/components/GalleryGrid";
import { GoldOrnament } from "@/components/Logo";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { BUSINESS } from "@/lib/config";

export const metadata: Metadata = {
  title: "Cake gallery",
  description: `Custom celebration cakes, cookies and treats made by Emily in ${BUSINESS.suburb}.`,
};

export default function CakesPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12">
        <div className="text-center">
          <p className="eyebrow">Made by Emily</p>
          <h1 className="mt-2 font-serif text-4xl sm:text-5xl">Cake gallery</h1>
          <GoldOrnament className="mt-4" />
          <p className="mx-auto mt-4 max-w-xl text-muted">
            A few favourites from birthdays, baby showers, baptisms and more. Tap a cake for a closer look, then design your own.
          </p>
        </div>
        <div className="mt-8">
          <GalleryGrid />
        </div>
        <p className="mt-10 text-center text-sm text-muted">
          More on Instagram:{" "}
          <a className="underline hover:text-rose" href={`https://instagram.com/${BUSINESS.instagram}`} target="_blank" rel="noopener noreferrer">
            @{BUSINESS.instagram}
          </a>
          {" · "}
          <Link className="underline hover:text-rose" href="/order">
            Design your cake
          </Link>
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
