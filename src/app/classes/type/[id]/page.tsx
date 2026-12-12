import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { GoldOrnament } from "@/components/Logo";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { BUSINESS } from "@/lib/config";
import { getRepo } from "@/lib/data";
import { sessionLabel } from "@/lib/domain/classes";
import { addDays, todayInBusinessTz } from "@/lib/domain/dates";
import { formatAud } from "@/lib/domain/money";
import { classPhoto } from "@/lib/gallery";
import { sessionsWithTypes } from "@/lib/services/classes";
import { ClassWaitlistForm } from "../../ClassWaitlistForm";
import { InterestForm } from "../../InterestForm";

export async function generateMetadata({ params }: PageProps<"/classes/type/[id]">): Promise<Metadata> {
  const { id } = await params;
  const type = /^[a-z0-9-]{1,60}$/.test(id) ? (await (await getRepo()).listClassTypes()).find((t) => t.id === id) : undefined;
  return { title: type?.name ?? "Class" };
}

export default async function ClassTypePage({ params }: PageProps<"/classes/type/[id]">) {
  await connection();
  const { id } = await params;
  if (!/^[a-z0-9-]{1,60}$/.test(id)) notFound();
  const repo = await getRepo();
  const today = todayInBusinessTz();
  const [types, rows, settings] = await Promise.all([repo.listClassTypes(), sessionsWithTypes(repo, addDays(today, 1)), repo.getSettings()]);
  const type = types.find((t) => t.id === id && t.visible);
  if (!type) notFound();
  const sessions = rows.filter((r) => r.type.id === type.id);
  const hours = Math.round(type.durationMinutes / 30) / 2;
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
        <Link href="/classes" className="text-sm text-muted hover:text-rose">
          &larr; All classes
        </Link>
        <div className="mt-4 grid items-start gap-8 md:grid-cols-[0.9fr_1.1fr]">
          <div className="relative aspect-[4/5] overflow-hidden rounded-t-full rounded-b-3xl ring-1 ring-line">
            <Image src={classPhoto(type.id, type.name)} alt={type.name} fill priority sizes="(min-width: 768px) 420px, 100vw" className="object-cover" />
          </div>
          <div>
            <p className="eyebrow">
              {type.level} · {type.ageNote}
            </p>
            <h1 className="mt-2 font-serif text-4xl sm:text-5xl" data-testid="class-title">
              {type.name}
            </h1>
            <GoldOrnament className="mt-4 justify-start" />
            <p className="mt-4 text-lg text-muted">{type.description}</p>
            <dl className="mt-6 grid grid-cols-3 gap-3 text-center">
              <div className="card p-3">
                <dt className="eyebrow !text-[0.6rem]">Price</dt>
                <dd className="mt-1 font-semibold">{formatAud(type.priceCents)} pp</dd>
              </div>
              <div className="card p-3">
                <dt className="eyebrow !text-[0.6rem]">Length</dt>
                <dd className="mt-1 font-semibold">{hours} hours</dd>
              </div>
              <div className="card p-3">
                <dt className="eyebrow !text-[0.6rem]">Where</dt>
                <dd className="mt-1 font-semibold">{BUSINESS.suburb}</dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-muted">
              Everything is supplied. Book {settings.groupDiscountMinSeats} or more seats and save {settings.groupDiscountPercent}%. The studio address is sent with
              your confirmed booking.
            </p>

            <h2 className="mt-8 font-serif text-2xl">Upcoming dates</h2>
            {sessions.length > 0 ? (
              <ul className="mt-3 grid gap-3" data-testid="type-sessions">
                {sessions.map(({ session, left }) => (
                  <li key={session.id} className="card flex flex-wrap items-center justify-between gap-3 p-4" data-testid={`session-${session.id}`}>
                    <div>
                      <p className="font-semibold">{sessionLabel(session)}</p>
                      <p className={`text-sm ${left <= 2 ? "font-semibold text-rose" : "text-muted"}`} data-testid="seats-left">
                        {left === 0 ? "Sold out" : left <= 2 ? `Only ${left} left` : `${left} seats left`}
                      </p>
                    </div>
                    {left > 0 ? (
                      <Link href={`/classes/${session.id}`} className="btn btn-primary !py-2" data-testid="book-session">
                        Book
                      </Link>
                    ) : (
                      <ClassWaitlistForm sessionId={session.id} />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-muted" data-testid="no-sessions">
                No dates are on the calendar yet. Register your interest below and you&apos;ll be the first to know.
              </p>
            )}
          </div>
        </div>

        <div className={`mt-10 grid gap-6 ${sessions.length === 0 ? "md:grid-cols-[1.3fr_0.7fr]" : ""}`}>
          {sessions.length === 0 && <InterestForm classTypeId={type.id} className={type.name} />}
          <div className="card flex flex-col justify-between gap-4 p-6">
            <div>
              <h2 className="font-serif text-2xl">Book a private class</h2>
              <p className="mt-1 text-sm text-muted">Hens, birthdays, team days and kids&apos; parties, on a date that suits you.</p>
            </div>
            <Link href="/classes/private" className="btn btn-ghost" data-testid="type-private-link">
              Request a private class
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
