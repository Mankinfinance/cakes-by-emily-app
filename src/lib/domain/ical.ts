// iCalendar (RFC 5545) for Emily's Google Calendar, both ways:
//   * writing: a private feed of pickups and classes she subscribes to
//   * reading: her own calendar's secret address, to find days she has marked busy
// Pure functions only, so they are easy to test.

import { addDays, BUSINESS_TZ, timeToMinutes } from "./dates";

// Writing --------------------------------------------------------------------------

/** Escape a TEXT value: backslash, semicolon, comma and newlines. */
export function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

/** Fold a content line to at most 75 octets, continuing with a single space (RFC 5545 3.1). */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with a space
    if (bytes + n > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export interface FeedEvent {
  uid: string;
  date: string; // YYYY-MM-DD, Sydney
  startTime: string; // HH:MM, Sydney
  durationMinutes: number;
  title: string;
  description?: string;
  location?: string;
  url?: string;
}

const hm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}00`;
const stampOf = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function eventLines(e: FeedEvent, stamp: Date): string[] {
  const start = timeToMinutes(e.startTime);
  const end = start + e.durationMinutes;
  const ymd = e.date.replace(/-/g, "");
  const endYmd = end >= 1440 ? addDays(e.date, 1).replace(/-/g, "") : ymd;
  const lines = [
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `DTSTAMP:${stampOf(stamp)}`,
    `DTSTART;TZID=${BUSINESS_TZ}:${ymd}T${hm(start)}`,
    `DTEND;TZID=${BUSINESS_TZ}:${endYmd}T${hm(end)}`,
    `SUMMARY:${icsEscape(e.title)}`,
  ];
  if (e.description) lines.push(`DESCRIPTION:${icsEscape(e.description)}`);
  if (e.location) lines.push(`LOCATION:${icsEscape(e.location)}`);
  if (e.url) lines.push(`URL:${e.url}`);
  lines.push("END:VEVENT");
  return lines;
}

/** A whole calendar. Lines end in CRLF and are folded. */
export function buildCalendar(opts: { name: string; events: FeedEvent[]; stamp: Date; prodId?: string }): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${opts.prodId ?? "-//Layered by Cakes by Emily//Orders//EN"}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsEscape(opts.name)}`,
    `X-WR-TIMEZONE:${BUSINESS_TZ}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...opts.events.flatMap((e) => eventLines(e, opts.stamp)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

// Reading ----------------------------------------------------------------------------

export interface ParsedEvent {
  summary: string;
  allDay: boolean;
  /** Sydney date the event starts on. */
  startDate: string;
  /** Last Sydney date the event covers (inclusive). */
  endDate: string;
  rrule: RRule | null;
  exdates: string[];
}

export interface RRule {
  freq: "DAILY" | "WEEKLY";
  interval: number;
  until: string | null; // YYYY-MM-DD
  count: number | null;
  byDay: number[]; // 0 = Sunday
}

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

/** Undo line folding: a line starting with a space or tab continues the previous one. */
export function unfold(text: string): string[] {
  return text.replace(/\r\n[ \t]|\n[ \t]|\r[ \t]/g, "").split(/\r\n|\n|\r/);
}

function parseProp(line: string): Prop | null {
  const colon = findValueColon(line);
  if (colon < 0) return null;
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const [name, ...rawParams] = head.split(";");
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: name.toUpperCase(), params, value };
}

/** The colon that starts the value, skipping colons inside quoted parameters. */
function findValueColon(line: string): number {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (c === ":" && !quoted) return i;
  }
  return -1;
}

export function icsUnescape(s: string): string {
  return s.replace(/\\([\\;,nN])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));
}

const DAYS: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

/** Sydney date for an instant. */
function sydneyDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/**
 * A DTSTART/DTEND/UNTIL/EXDATE value as a Sydney date, plus whether it is a date only.
 * UTC times ("Z") are converted to Sydney; floating and TZID times keep their own date.
 */
export function icsDate(value: string, params: Record<string, string> = {}): { date: string; allDay: boolean; minutes: number } | null {
  const v = value.trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v);
  if (!m) return null;
  const [, y, mo, d, hh, mi, , z] = m;
  const date = `${y}-${mo}-${d}`;
  if (params.VALUE === "DATE" || hh === undefined) return { date, allDay: true, minutes: 0 };
  if (z) {
    const inst = new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mi));
    const local = sydneyDate(inst);
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: BUSINESS_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(inst);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const min = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return { date: local, allDay: false, minutes: h * 60 + min };
  }
  return { date, allDay: false, minutes: +hh * 60 + +mi };
}

function parseRRule(value: string): RRule | null {
  const kv = Object.fromEntries(
    value.split(";").map((p) => {
      const [k, ...rest] = p.split("=");
      return [k.toUpperCase(), rest.join("=")];
    }),
  );
  if (kv.FREQ !== "DAILY" && kv.FREQ !== "WEEKLY") return null;
  const until = kv.UNTIL ? icsDate(kv.UNTIL)?.date ?? null : null;
  const count = kv.COUNT ? Math.max(1, Math.min(1000, parseInt(kv.COUNT, 10) || 1)) : null;
  const interval = Math.max(1, Math.min(52, parseInt(kv.INTERVAL ?? "1", 10) || 1));
  const byDay = (kv.BYDAY ?? "")
    .split(",")
    .map((d) => DAYS[d.trim().slice(-2).toUpperCase()])
    .filter((d): d is number => d !== undefined);
  return { freq: kv.FREQ, interval, until, count, byDay };
}

/** Every VEVENT in a calendar file. Unknown or malformed events are skipped. */
export function parseIcs(text: string): ParsedEvent[] {
  const events: ParsedEvent[] = [];
  let cur: Prop[] | null = null;
  for (const line of unfold(text)) {
    if (/^BEGIN:VEVENT$/i.test(line.trim())) {
      cur = [];
      continue;
    }
    if (/^END:VEVENT$/i.test(line.trim())) {
      if (cur) {
        const ev = toEvent(cur);
        if (ev) events.push(ev);
      }
      cur = null;
      continue;
    }
    if (cur) {
      const p = parseProp(line);
      if (p) cur.push(p);
    }
  }
  return events;
}

function toEvent(props: Prop[]): ParsedEvent | null {
  const get = (n: string) => props.find((p) => p.name === n);
  const start = get("DTSTART");
  if (!start) return null;
  const s = icsDate(start.value, start.params);
  if (!s) return null;
  if ((get("STATUS")?.value ?? "").toUpperCase() === "CANCELLED") return null;
  const endProp = get("DTEND");
  const e = endProp ? icsDate(endProp.value, endProp.params) : null;
  let endDate = s.date;
  if (e) {
    // All-day DTEND is exclusive; a timed event ending at midnight ends the day before.
    endDate = s.allDay || e.minutes === 0 ? addDays(e.date, -1) : e.date;
    if (endDate < s.date) endDate = s.date;
  }
  const rr = get("RRULE");
  const exdates = props
    .filter((p) => p.name === "EXDATE")
    .flatMap((p) => p.value.split(",").map((v) => icsDate(v, p.params)?.date))
    .filter((d): d is string => !!d);
  return {
    summary: icsUnescape(get("SUMMARY")?.value ?? ""),
    allDay: s.allDay,
    startDate: s.date,
    endDate,
    rrule: rr ? parseRRule(rr.value) : null,
    exdates,
  };
}

const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Start dates of each occurrence, from the event's own start up to `to` (inclusive). */
export function occurrences(ev: ParsedEvent, to: string): string[] {
  if (!ev.rrule) return [ev.startDate];
  const r = ev.rrule;
  const out: string[] = [];
  const last = r.until && r.until < to ? r.until : to;
  const ex = new Set(ev.exdates);
  let emitted = 0;
  if (r.freq === "DAILY") {
    for (let d = ev.startDate; d <= last; d = addDays(d, r.interval)) {
      if (r.count !== null && emitted >= r.count) break;
      emitted++;
      if (!ex.has(d)) out.push(d);
    }
    return out;
  }
  // WEEKLY: each BYDAY (or the start's weekday) in every interval-th week.
  const days = r.byDay.length ? r.byDay : [weekdayOf(ev.startDate)];
  const weekStart = addDays(ev.startDate, -weekdayOf(ev.startDate));
  for (let w = weekStart; w <= last; w = addDays(w, 7 * r.interval)) {
    for (const wd of [...days].sort((a, b) => a - b)) {
      const d = addDays(w, wd);
      if (d < ev.startDate || d > last) continue;
      if (r.count !== null && emitted >= r.count) return out;
      emitted++;
      if (!ex.has(d)) out.push(d);
    }
  }
  return out;
}

export function parseKeywords(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 20);
}

/**
 * Days to block for new orders: every date covered by an all-day event whose title
 * holds one of the keywords, between `from` and `to` (inclusive).
 */
export function busyDays(events: ParsedEvent[], opts: { from: string; to: string; keywords: string[] }): { date: string; note: string }[] {
  const out = new Map<string, string>();
  const kws = opts.keywords.map((k) => k.toLowerCase());
  for (const ev of events) {
    if (!ev.allDay) continue;
    const title = ev.summary.toLowerCase();
    if (!kws.some((k) => matchesWord(title, k))) continue;
    const length = Math.max(0, Math.round((Date.parse(ev.endDate) - Date.parse(ev.startDate)) / 86_400_000));
    for (const start of occurrences(ev, opts.to)) {
      for (let i = 0; i <= Math.min(length, 60); i++) {
        const d = addDays(start, i);
        if (d < opts.from || d > opts.to) continue;
        if (!out.has(d)) out.set(d, `Google Calendar: ${ev.summary}`.slice(0, 200));
      }
    }
  }
  return [...out.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, note]) => ({ date, note }));
}

/** Whole-word match, so "off" matches "Day off" but not "coffee". */
function matchesWord(title: string, keyword: string): boolean {
  const esc = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${esc}($|[^a-z0-9])`, "i").test(title);
}

/** Only Google Calendar's own https addresses may be fetched (no other hosts). */
export function isGoogleCalendarUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" && u.hostname === "calendar.google.com" && !u.username && !u.password && (u.port === "" || u.port === "443");
  } catch {
    return false;
  }
}
