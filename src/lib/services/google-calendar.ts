// Emily's Google Calendar, both ways, without Google sign-in:
//   * out: a private iCal feed of paid pickups and classes she subscribes to by URL
//   * in: her calendar's secret iCal address, read daily to block busy days

import { addDays, todayInBusinessTz } from "../domain/dates";
import { buildCalendar, busyDays, isGoogleCalendarUrl, parseIcs, parseKeywords, type FeedEvent } from "../domain/ical";
import type { Repository } from "../data/repository";
import { nowOf, OrderError, type LightDeps } from "./common";
import { calendarToken, safeEqual } from "./tokens";
import { testRoutesEnabled } from "../test-mode";

/** The feed's address. Its token changes when Emily resets the link. */
export async function feedUrl(repo: Repository, baseUrl: string): Promise<string> {
  const sync = await repo.getCalendarSync();
  return `${baseUrl}/api/calendar/${calendarToken(sync.feedVersion)}.ics`;
}

export async function feedTokenValid(repo: Repository, token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const sync = await repo.getCalendarSync();
  return safeEqual(token, calendarToken(sync.feedVersion));
}

/** Rotate the feed link: the old one stops working straight away. */
export async function resetFeed(repo: Repository): Promise<void> {
  const sync = await repo.getCalendarSync();
  await repo.saveCalendarSync({ feedVersion: sync.feedVersion + 1 });
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Customer";

/** A short cake description from the order's line items, e.g. "2-tier drip". */
function cakeSummary(items: { category: string; name: string }[]): string {
  const size = items.find((i) => i.category === "size")?.name ?? "";
  const finish = items.find((i) => i.category === "finish")?.name ?? "";
  return [size, finish].filter(Boolean).join(", ").toLowerCase() || "cake";
}

/**
 * Every paid cake order, class, seasonal box and corporate pickup from 30 days ago
 * onwards. Titles use first names only: no surnames, phone numbers or emails.
 */
export async function buildFeed(deps: Pick<LightDeps, "repo" | "baseUrl" | "now">): Promise<string> {
  const { repo, baseUrl } = deps;
  const now = nowOf(deps);
  const from = addDays(todayInBusinessTz(now), -30);
  const [orders, sessions, types, boxOrders, corporate, bookings] = await Promise.all([
    repo.listOrders(),
    repo.listSessions({ fromDate: from }),
    repo.listClassTypes(),
    repo.listBoxOrders(),
    repo.listCorporateOrders(),
    repo.listBookings(),
  ]);
  const events: FeedEvent[] = [];

  for (const o of orders) {
    if (o.stage === "awaiting_payment" || o.stage === "cancelled" || o.pickupDate < from) continue;
    const allergy = [o.dietary.length ? `Dietary: ${o.dietary.join(", ")}` : "", o.allergyNotes ? `ALLERGIES: ${o.allergyNotes}` : ""].filter(Boolean);
    events.push({
      uid: `order-${o.id}@layered`,
      date: o.pickupDate,
      startTime: o.pickupSlot,
      durationMinutes: 30,
      title: `${allergy.length ? "⚠ " : ""}Pickup: ${firstName(o.customerName)}, ${cakeSummary(o.items)}`,
      description: [`Order ${o.reference}`, ...allergy, `${baseUrl}/admin/orders/${o.id}`].join("\n"),
      url: `${baseUrl}/admin/orders/${o.id}`,
    });
  }

  const typeById = new Map(types.map((t) => [t.id, t]));
  for (const s of sessions) {
    if (s.status !== "scheduled") continue;
    const t = typeById.get(s.classTypeId);
    if (!t) continue;
    const paid = bookings.filter((b) => b.sessionId === s.id && b.status === "paid");
    const allergyCount = paid.flatMap((b) => b.guests).filter((g) => g.allergies.trim()).length;
    events.push({
      uid: `class-${s.id}@layered`,
      date: s.date,
      startTime: s.startTime,
      durationMinutes: t.durationMinutes,
      title: `Class: ${t.name} (${s.booked}/${s.seats})`,
      description: [`${s.booked} of ${s.seats} seats booked`, allergyCount ? `${allergyCount} guest(s) with allergies` : "", `${baseUrl}/admin/classes/${s.id}`]
        .filter(Boolean)
        .join("\n"),
      url: `${baseUrl}/admin/classes/${s.id}`,
    });
  }

  for (const b of boxOrders) {
    if (b.status !== "paid" || b.pickupDate < from) continue;
    events.push({
      uid: `box-${b.id}@layered`,
      date: b.pickupDate,
      startTime: b.pickupSlot,
      durationMinutes: 30,
      title: `Box pickup: ${firstName(b.customerName)}, ${b.quantity} x ${b.boxName}`,
      description: [`Order ${b.reference}`, `${baseUrl}/admin/boxes`].join("\n"),
    });
  }

  for (const c of corporate) {
    if (c.status === "awaiting_payment" || c.status === "cancelled" || c.status === "collected" || c.pickupDate < from) continue;
    events.push({
      uid: `corporate-${c.id}@layered`,
      date: c.pickupDate,
      startTime: c.pickupSlot,
      durationMinutes: 30,
      title: `Corporate pickup: ${c.companyName || firstName(c.contactName)}, ${c.quantity} ${c.packageName}`,
      description: [`Order ${c.reference}`, `${baseUrl}/admin/corporate`].join("\n"),
    });
  }

  events.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  return buildCalendar({ name: "Layered orders", events, stamp: now });
}

// Busy days from Google Calendar ---------------------------------------------------------

const MAX_BYTES = 2_000_000;
const SYNC_DAYS = 120;

export type Fetcher = (url: string, init: { signal: AbortSignal; redirect: "error" }) => Promise<Response>;

export async function saveGoogleCalendar(repo: Repository, url: string, keywords: string): Promise<void> {
  // "__keep__" means only the words changed: keep the saved address.
  const trimmed = url.trim() === "__keep__" ? (await repo.getCalendarSync()).googleIcsUrl : url.trim();
  if (trimmed && !isGoogleCalendarUrl(trimmed)) {
    throw new OrderError("Paste the \"Secret address in iCal format\" from Google Calendar. It starts with https://calendar.google.com/");
  }
  const kws = parseKeywords(keywords);
  if (!kws.length) throw new OrderError("Add at least one word, like busy or off.");
  await repo.saveCalendarSync({ googleIcsUrl: trimmed, busyKeywords: kws.join(", ") });
  if (!trimmed) await repo.replaceSyncedDaysOff([]);
}

/** Read her Google Calendar and replace the synced days off. Errors are saved, not thrown. */
export async function syncGoogleCalendar(
  deps: Pick<LightDeps, "repo" | "now">,
  fetcher: Fetcher = (u, i) => fetch(u, i),
): Promise<{ ok: boolean; count: number; error?: string }> {
  const sync = await deps.repo.getCalendarSync();
  if (!sync.googleIcsUrl) return { ok: false, count: 0, error: "No Google Calendar address saved." };
  const done = async (r: { ok: boolean; count: number; error?: string }) => {
    await deps.repo.saveCalendarSync({
      lastSyncAt: nowOf(deps).toISOString(),
      lastSyncCount: r.ok ? r.count : sync.lastSyncCount,
      lastSyncError: r.error ?? "",
    });
    return r;
  };
  if (!isGoogleCalendarUrl(sync.googleIcsUrl)) return done({ ok: false, count: 0, error: "That address is not a Google Calendar address." });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  let text: string;
  try {
    const res = await fetcher(sync.googleIcsUrl, { signal: ctrl.signal, redirect: "error" });
    if (!res.ok) return done({ ok: false, count: 0, error: `Google Calendar answered ${res.status}. Check the address is the secret iCal one.` });
    text = await readLimited(res, MAX_BYTES);
  } catch (err) {
    const msg = err instanceof Error && err.name === "AbortError" ? "Google Calendar took too long to answer." : err instanceof Error ? err.message : "Could not reach Google Calendar.";
    return done({ ok: false, count: 0, error: msg.slice(0, 300) });
  } finally {
    clearTimeout(timer);
  }
  if (!/BEGIN:VCALENDAR/i.test(text)) return done({ ok: false, count: 0, error: "That address did not return a calendar." });
  const today = todayInBusinessTz(nowOf(deps));
  const days = busyDays(parseIcs(text), { from: today, to: addDays(today, SYNC_DAYS), keywords: parseKeywords(sync.busyKeywords) });
  await deps.repo.replaceSyncedDaysOff(days);
  return done({ ok: true, count: days.length });
}

async function readLimited(res: Response, max: number): Promise<string> {
  if (!res.body) return (await res.text()).slice(0, max);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel();
      throw new Error("The calendar is too large to read.");
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    all.set(c, off);
    off += c.length;
  }
  return new TextDecoder().decode(all);
}

/**
 * The fetch used to read Google Calendar. In local test mode (memory adapter, never in
 * production) it answers with a small sample calendar, so the admin page can be tested
 * without reaching Google.
 */
export function calendarFetcher(): Fetcher {
  if (!testRoutesEnabled()) return (u, i) => fetch(u, i);
  return async () => {
    const today = todayInBusinessTz();
    const ymd = (d: string) => d.replace(/-/g, "");
    const body = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "SUMMARY:Family holiday",
      `DTSTART;VALUE=DATE:${ymd(addDays(today, 10))}`,
      `DTEND;VALUE=DATE:${ymd(addDays(today, 12))}`,
      "END:VEVENT",
      "BEGIN:VEVENT",
      "SUMMARY:Dentist",
      `DTSTART:${ymd(addDays(today, 5))}T010000Z`,
      `DTEND:${ymd(addDays(today, 5))}T020000Z`,
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n");
    return new Response(body, { status: 200, headers: { "content-type": "text/calendar" } });
  };
}
