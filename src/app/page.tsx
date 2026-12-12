import Link from "next/link";
import { connection } from "next/server";
import { getRepo } from "@/lib/data";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { BUSINESS } from "@/lib/config";
import Image from "next/image";
import { GoldOrnament, LogoMark, TierStripe } from "@/components/Logo";
import { GALLERY, galleryPhoto } from "@/lib/gallery";

const steps = [
  { title: "Design it", body: "Choose the size, flavour, finish, colours and decorations. The price updates as you go." },
  { title: "Pick a date and time", body: "See which dates are free and choose a 30 minute pickup window." },
  { title: "Pay your deposit", body: "A secure deposit through Stripe locks in your date. The balance is due before pickup." },
  { title: "Watch it come to life", body: "Follow your cake's progress with updates and photos from Emily." },
];

const FEATURED = ["naked-berries", "thirty-gold", "painted-pink", "stars-one", "wildflower", "baptism", "oh-baby", "smash-heart"]
  .map((f) => GALLERY.find((g) => g.file === f)!)
  .filter(Boolean);

export default async function Home() {
  await connection();
  const repo = await getRepo();
  const [reviews, settings] = await Promise.all([repo.listReviews({ status: "approved" }), repo.getSettings()]);
  const shown = reviews.filter((r) => r.consentToPublish).slice(0, 6);
  const photos = await Promise.all(shown.map((r) => (r.photoPath ? repo.mediaUrl(r.photoPath) : Promise.resolve(null))));
  const google = settings.reviewUrl || process.env.REVIEW_URL || "";
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <section className="relative overflow-hidden" data-testid="hero">
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-12 sm:py-20 md:grid-cols-[1.1fr_0.9fr]">
            <div className="flex flex-col items-center text-center md:items-start md:text-left">
              <LogoMark size={96} title="Layered by Cakes by Emily logo" className="md:hidden" />
              <p className="eyebrow mt-4 md:mt-0">Custom celebration cakes · {BUSINESS.suburb}</p>
              <h1 className="mt-3 font-serif text-5xl leading-[1.05] sm:text-6xl">
                Layered
                <span className="mt-2 block font-sans text-base tracking-[0.4em] text-rose">cakes by emily</span>
              </h1>
              <GoldOrnament className="mt-5 md:justify-start" />
              <p className="mt-5 max-w-md text-lg text-muted">
                Custom celebration cakes, designed by you. Birthdays, first birthdays, baby showers, baptisms, engagements and more. Design your
                cake, see the price straight away and book your pickup time in a few minutes.
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3 md:justify-start">
                <Link href="/order" className="btn btn-primary">
                  Design your cake
                </Link>
                <a href={`https://instagram.com/${BUSINESS.instagram}`} className="btn btn-ghost" target="_blank" rel="noopener noreferrer">
                  See more on Instagram
                </a>
              </div>
            </div>
            <div className="relative mx-auto w-full max-w-sm pb-8 pl-8" data-testid="hero-photos">
              <div className="absolute right-0 top-0 h-[calc(100%-2rem)] w-[calc(100%-2rem)] translate-x-3 -translate-y-3 rounded-t-full rounded-b-3xl border border-gold-bright/60" aria-hidden="true" />
              <div className="relative aspect-[3/4] overflow-hidden rounded-t-full rounded-b-3xl shadow-[0_30px_60px_-30px_rgb(46_32_39/0.45)]">
                <Image
                  src={galleryPhoto("naked-berries")}
                  alt="Naked layer cake with fresh strawberries, roses and a gold Happy Birthday topper"
                  fill
                  priority
                  sizes="(min-width: 768px) 352px, 90vw"
                  className="object-cover"
                />
              </div>
              <div className="absolute bottom-0 left-0 h-32 w-32 overflow-hidden rounded-full border-4 border-paper shadow-lg sm:h-36 sm:w-36">
                <Image src={galleryPhoto("thirty-gold")} alt="Black and gold drip cake" fill sizes="144px" className="object-cover" />
              </div>
              <div className="absolute -right-2 bottom-12 hidden rounded-full bg-paper p-1.5 shadow-md md:block">
                <LogoMark size={64} title="Layered by Cakes by Emily logo" />
              </div>
            </div>
          </div>
          <TierStripe />
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14" data-testid="home-gallery">
          <div className="text-center">
            <p className="eyebrow">Recent creations</p>
            <h2 className="mt-2 font-serif text-4xl">From Emily&apos;s kitchen</h2>
            <GoldOrnament className="mt-4" />
          </div>
          <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {FEATURED.map((g) => (
              <li key={g.file} className="relative aspect-[3/4] overflow-hidden rounded-2xl ring-1 ring-line">
                <Image src={galleryPhoto(g.file)} alt={g.alt} fill sizes="(min-width: 640px) 25vw, 50vw" className="object-cover" />
              </li>
            ))}
          </ul>
          <div className="mt-8 text-center">
            <Link href="/cakes" className="btn btn-ghost" data-testid="see-gallery">
              See the full gallery
            </Link>
          </div>
        </section>

        <section id="how" className="bg-white py-14">
          <div className="mx-auto max-w-5xl px-4">
            <p className="eyebrow text-center">Four simple steps</p>
            <h2 className="mt-2 text-center font-serif text-4xl">How it works</h2>
            <GoldOrnament className="mt-4" />
            <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((s, i) => (
                <li key={s.title} className="card p-5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-gold-bright font-serif text-xl text-rose">
                    {i + 1}
                  </span>
                  <h3 className="mt-2 font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto grid max-w-5xl gap-6 px-4 pt-14 sm:grid-cols-2">
          <Link href="/boxes" className="card group overflow-hidden hover:border-rose" data-testid="home-boxes">
            <span className="relative block h-44 overflow-hidden">
              <Image src={galleryPhoto("teacher-cookies")} alt="" fill sizes="(min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
            </span>
            <span className="block p-6">
              <span className="block font-serif text-2xl">Seasonal boxes</span>
              <span className="mt-1 block text-muted">Limited pre-order treat boxes for Christmas, teachers and Mother&apos;s Day.</span>
            </span>
          </Link>
          <Link href="/vouchers" className="card group overflow-hidden hover:border-rose" data-testid="home-vouchers">
            <span className="relative block h-44 overflow-hidden">
              <Image src={galleryPhoto("white-roses")} alt="" fill sizes="(min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
            </span>
            <span className="block p-6">
              <span className="block font-serif text-2xl">Gift vouchers</span>
              <span className="mt-1 block text-muted">Emailed instantly, and spent on any cake.</span>
            </span>
          </Link>
        </section>

        <section className="mx-auto grid max-w-5xl gap-6 px-4 pt-6 sm:grid-cols-2">
          <Link href="/classes" className="card group overflow-hidden hover:border-rose" data-testid="home-classes">
            <span className="relative block h-44 overflow-hidden">
              <Image src={galleryPhoto("painted-pink")} alt="" fill sizes="(min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
            </span>
            <span className="block p-6">
              <span className="block font-serif text-2xl">Cake and Sip classes</span>
              <span className="mt-1 block text-muted">Learn buttercream florals or drip cakes with a glass of wine. Kids&apos; classes and private parties too.</span>
            </span>
          </Link>
          <Link href="/corporate" className="card group overflow-hidden hover:border-rose" data-testid="home-corporate">
            <span className="relative block h-44 overflow-hidden">
              <Image src={galleryPhoto("wedding-cookies")} alt="" fill sizes="(min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
            </span>
            <span className="block p-6">
              <span className="block font-serif text-2xl">Corporate orders</span>
              <span className="mt-1 block text-muted">Logo cookies and cupcakes for your team or clients.</span>
            </span>
          </Link>
        </section>

        {shown.length > 0 && (
          <section className="mx-auto max-w-5xl px-4 pt-14" data-testid="home-reviews">
            <p className="eyebrow">From our customers</p>
            <h2 className="mt-2 font-serif text-3xl">Kind words</h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((r, i) => (
                <li key={r.id} className="card overflow-hidden">
                  {photos[i] && (
                    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
                    <img src={photos[i]!} alt={`Cake reviewed by ${r.displayName}`} className="h-48 w-full object-cover" />
                  )}
                  <div className="p-5">
                    <p className="text-gold-bright" aria-label={`${r.rating} out of 5 stars`}>{"★".repeat(r.rating)}<span className="text-line">{"★".repeat(5 - r.rating)}</span></p>
                    {r.text && <p className="mt-2 text-sm">&ldquo;{r.text}&rdquo;</p>}
                    <p className="mt-2 text-sm font-semibold">{r.displayName}</p>
                  </div>
                </li>
              ))}
            </ul>
            {google && (
              <p className="mt-4 text-sm">
                <a href={google} className="underline" target="_blank" rel="noopener noreferrer">
                  Read more reviews or leave one on Google
                </a>
              </p>
            )}
          </section>
        )}

        <section className="mx-auto max-w-5xl px-4 py-14">
          <div className="card flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-2xl">Allergies or dietary needs?</h2>
              <p className="mt-1 text-muted">
                Filter by nut-free, egg-free, dairy-free or gluten-friendly in the builder. Every flavour lists its allergens.
              </p>
            </div>
            <Link href="/order" className="btn btn-primary shrink-0">
              Start designing
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
