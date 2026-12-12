"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { GALLERY, GALLERY_CATEGORIES, galleryPhoto, type GalleryCategory } from "@/lib/gallery";

/** Filterable photo grid of Emily's cakes, with a close-up view. */
export function GalleryGrid() {
  const [filter, setFilter] = useState<GalleryCategory | "All">("All");
  const [open, setOpen] = useState<number | null>(null);
  const items = filter === "All" ? GALLERY : GALLERY.filter((g) => g.category === filter);
  const current = open === null ? null : items[open];

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % items.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + items.length) % items.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, items.length]);

  return (
    <div>
      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Filter cakes">
        {(["All", ...GALLERY_CATEGORIES] as const).map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={filter === c} onClick={() => setFilter(c)} data-testid={`filter-${c}`}>
            {c}
          </button>
        ))}
      </div>
      <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" data-testid="gallery-grid">
        {items.map((g, i) => (
          <li key={g.file}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="group block w-full overflow-hidden rounded-2xl bg-white text-left ring-1 ring-line"
              data-testid="gallery-item"
            >
              <span className="relative block aspect-[3/4] overflow-hidden">
                <Image
                  src={galleryPhoto(g.file)}
                  alt={g.alt}
                  fill
                  sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </span>
              <span className="block px-3 py-2.5">
                <span className="block text-sm font-semibold leading-snug">{g.title}</span>
                <span className="eyebrow !text-[0.6rem]">{g.category}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {current && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-plum/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={current.title}
          onClick={() => setOpen(null)}
          data-testid="gallery-viewer"
        >
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-paper" onClick={(e) => e.stopPropagation()}>
            <div className="relative aspect-[3/4]">
              <Image src={galleryPhoto(current.file)} alt={current.alt} fill sizes="(min-width: 640px) 448px, 100vw" className="object-cover" />
            </div>
            <div className="flex items-center justify-between gap-3 p-4">
              <div>
                <p className="font-serif text-xl">{current.title}</p>
                <p className="eyebrow !text-[0.62rem]">{current.category}</p>
              </div>
              <Link href="/order" className="btn btn-primary shrink-0 !px-4 !py-2 text-sm">
                Design yours
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setOpen(null)}
              className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-paper/90 text-xl"
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
