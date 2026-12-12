import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryRepository as repo, resetMemoryStore } from "@/lib/data/memory";
import { addDays } from "@/lib/domain/dates";
import { buildCalendar, busyDays, foldLine, icsDate, icsEscape, isGoogleCalendarUrl, occurrences, parseIcs, parseKeywords, unfold } from "@/lib/domain/ical";
import type { Email, Mailer } from "@/lib/services/email";
import { notifyInterest, registerInterest } from "@/lib/services/class-interest";
import { buildFeed, feedTokenValid, feedUrl, resetFeed, saveGoogleCalendar, syncGoogleCalendar, type Fetcher } from "@/lib/services/google-calendar";
import { calendarToken } from "@/lib/services/tokens";
import type { Repository } from "@/lib/data/repository";

const NOW = new Date("2026-12-12T01:00:00Z"); // 12 Dec 2026, midday in Sydney
beforeAll(() => {
  vi.stubEnv("DATA_ADAPTER", "memory");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const sent: Email[] = [];
let failNext = false;
const mailer: Mailer = {
  async send(e) {
    if (failNext) {
      failNext = false;
      throw new Error("mail down");
    }
    sent.push(e);
  },
};
const deps = () => ({ repo, mailer, baseUrl: "https://cakes.test", now: NOW });

beforeEach(() => {
  resetMemoryStore();
  sent.length = 0;
  failNext = false;
});

describe("writing iCalendar", () => {
  it("escapes text values", () => {
    expect(icsEscape("a;b,c\\d\nline2")).toBe("a\\;b\\,c\\\\d\\nline2");
  });

  it("folds long lines at 75 octets, counting multibyte characters", () => {
    const long = "SUMMARY:" + "x".repeat(200);
    const folded = foldLine(long).split("\r\n");
    expect(folded.length).toBeGreaterThan(2);
    const enc = new TextEncoder();
    for (const l of folded) expect(enc.encode(l).length).toBeLessThanOrEqual(75);
    expect(folded.slice(1).every((l) => l.startsWith(" "))).toBe(true);
    expect(unfold(foldLine(long)).join("")).toBe(long);
    const emoji = "SUMMARY:" + "⚠".repeat(40);
    for (const l of foldLine(emoji).split("\r\n")) expect(enc.encode(l).length).toBeLessThanOrEqual(75);
    expect(unfold(foldLine(emoji))[0]).toBe(emoji);
  });

  it("builds a calendar in Sydney time with CRLF lines", () => {
    const ics = buildCalendar({
      name: "Layered orders",
      stamp: NOW,
      events: [{ uid: "o1@layered", date: "2026-12-20", startTime: "23:45", durationMinutes: 30, title: "Pickup: Sam, 2-tier, drip", description: "Order CBE-1\nALLERGIES: nuts" }],
    });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;TZID=Australia/Sydney:20261220T234500");
    expect(ics).toContain("DTEND;TZID=Australia/Sydney:20261221T001500");
    expect(ics).toContain("SUMMARY:Pickup: Sam\\, 2-tier\\, drip");
    expect(ics).toContain("DESCRIPTION:Order CBE-1\\nALLERGIES: nuts");
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    // It reads back.
    const back = parseIcs(ics);
    expect(back).toHaveLength(1);
    expect(back[0]).toMatchObject({ summary: "Pickup: Sam, 2-tier, drip", startDate: "2026-12-20", allDay: false });
  });
});

describe("reading Google Calendar", () => {
  const cal = (...events: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...events.flatMap((e) => ["BEGIN:VEVENT", ...e.split("\n"), "END:VEVENT"]), "END:VCALENDAR"].join("\r\n");

  it("reads all-day, UTC and TZID times", () => {
    const evs = parseIcs(
      cal(
        "SUMMARY:Away\nDTSTART;VALUE=DATE:20261224\nDTEND;VALUE=DATE:20261227",
        "SUMMARY:Late flight\nDTSTART:20261214T150000Z\nDTEND:20261214T160000Z",
        'SUMMARY:Lunch\nDTSTART;TZID="Australia/Sydney":20261215T120000\nDTEND;TZID=Australia/Sydney:20261215T130000',
      ),
    );
    expect(evs[0]).toMatchObject({ summary: "Away", allDay: true, startDate: "2026-12-24", endDate: "2026-12-26" });
    // 15:00 UTC on the 14th is 2am on the 15th in Sydney (daylight time).
    expect(evs[1]).toMatchObject({ allDay: false, startDate: "2026-12-15" });
    expect(evs[2]).toMatchObject({ allDay: false, startDate: "2026-12-15", endDate: "2026-12-15" });
    expect(icsDate("20260701T000000Z")?.date).toBe("2026-07-01"); // winter: UTC+10, 10am
  });

  it("unfolds lines, unescapes text and skips cancelled or broken events", () => {
    const evs = parseIcs(
      ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "SUMMARY:Day off\\, for real", " and more", "DTSTART;VALUE=DATE:20261230", "END:VEVENT", "BEGIN:VEVENT", "SUMMARY:Off", "STATUS:CANCELLED", "DTSTART;VALUE=DATE:20261231", "END:VEVENT", "BEGIN:VEVENT", "SUMMARY:No date", "END:VEVENT", "END:VCALENDAR"].join("\r\n"),
    );
    expect(evs).toHaveLength(1);
    expect(evs[0].summary).toBe("Day off, for realand more");
    expect(evs[0].endDate).toBe("2026-12-30");
  });

  it("expands daily and weekly repeats with COUNT, UNTIL, INTERVAL, BYDAY and EXDATE", () => {
    const [daily] = parseIcs(cal("SUMMARY:Off\nDTSTART;VALUE=DATE:20261214\nRRULE:FREQ=DAILY;COUNT=3"));
    expect(occurrences(daily, "2027-12-31")).toEqual(["2026-12-14", "2026-12-15", "2026-12-16"]);
    const [weekly] = parseIcs(cal("SUMMARY:Off\nDTSTART;VALUE=DATE:20261214\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261231\nEXDATE;VALUE=DATE:20261216"));
    expect(occurrences(weekly, "2027-12-31")).toEqual(["2026-12-14", "2026-12-21", "2026-12-23", "2026-12-28", "2026-12-30"]);
    const [fortnight] = parseIcs(cal("SUMMARY:Off\nDTSTART;VALUE=DATE:20261213\nRRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3"));
    expect(occurrences(fortnight, "2027-12-31")).toEqual(["2026-12-13", "2026-12-27", "2027-01-10"]);
    const [monthly] = parseIcs(cal("SUMMARY:Off\nDTSTART;VALUE=DATE:20261213\nRRULE:FREQ=MONTHLY"));
    expect(occurrences(monthly, "2027-12-31")).toEqual(["2026-12-13"]); // unsupported repeats count once
  });

  it("blocks only all-day events whose title holds a keyword, inside the window", () => {
    const evs = parseIcs(
      cal(
        "SUMMARY:Holiday at the beach\nDTSTART;VALUE=DATE:20261228\nDTEND;VALUE=DATE:20261231",
        "SUMMARY:Coffee with Jo\nDTSTART;VALUE=DATE:20261218",
        "SUMMARY:Busy\nDTSTART:20261219T010000Z\nDTEND:20261219T020000Z",
        "SUMMARY:Day OFF\nDTSTART;VALUE=DATE:20261201",
        "SUMMARY:away\nDTSTART;VALUE=DATE:20270601",
      ),
    );
    const days = busyDays(evs, { from: "2026-12-12", to: "2027-04-11", keywords: parseKeywords("busy, off, away, holiday") });
    expect(days.map((d) => d.date)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30"]);
    expect(days[0].note).toBe("Google Calendar: Holiday at the beach");
  });

  it("only allows Google Calendar's own https addresses", () => {
    expect(isGoogleCalendarUrl("https://calendar.google.com/calendar/ical/abc%40gmail.com/private-123/basic.ics")).toBe(true);
    for (const bad of [
      "http://calendar.google.com/calendar/ical/x/basic.ics",
      "https://calendar.google.com.evil.example/x.ics",
      "https://evil.example/?u=https://calendar.google.com/",
      "https://user:pw@calendar.google.com/x.ics",
      "https://calendar.google.com:8443/x.ics",
      "https://169.254.169.254/latest",
      "not a url",
    ])
      expect(isGoogleCalendarUrl(bad), bad).toBe(false);
  });
});

describe("the private feed", () => {
  it("has a secret link that stops working when reset", async () => {
    const url = await feedUrl(repo, "https://cakes.test");
    const token = /\/api\/calendar\/([A-Za-z0-9_-]{43})\.ics$/.exec(url)![1];
    expect(await feedTokenValid(repo, token)).toBe(true);
    expect(await feedTokenValid(repo, token.slice(0, -1) + (token.endsWith("A") ? "B" : "A"))).toBe(false);
    await resetFeed(repo);
    expect(await feedTokenValid(repo, token)).toBe(false);
    expect(await feedTokenValid(repo, calendarToken(2))).toBe(true);
  });

  it("lists paid pickups, classes, boxes and corporate orders with first names only", async () => {
    const stub = {
      ...repo,
      listOrders: async () => [
        {
          id: "o1",
          reference: "CBE-AAAA",
          stage: "confirmed",
          customerName: "Sophia Smith",
          pickupDate: "2026-12-20",
          pickupSlot: "10:00",
          items: [
            { itemId: "s", category: "size", name: "Two tier", amountCents: 1 },
            { itemId: "f", category: "finish", name: "Drip", amountCents: 1 },
          ],
          dietary: ["nut-free"],
          allergyNotes: "Peanuts",
          email: "sophia@example.com",
          phone: "0400111222",
        },
        { id: "o2", reference: "CBE-BBBB", stage: "awaiting_payment", customerName: "Unpaid Person", pickupDate: "2026-12-20", pickupSlot: "11:00", items: [], dietary: [], allergyNotes: "" },
      ],
      listSessions: async () => [{ id: "s1", classTypeId: "class-florals", date: "2026-12-19", startTime: "14:00", seats: 8, booked: 3, status: "scheduled" }],
      listBookings: async () => [{ sessionId: "s1", status: "paid", guests: [{ name: "A", allergies: "egg" }, { name: "B", allergies: "" }] }],
      listBoxOrders: async () => [{ id: "b1", reference: "BOX-1", status: "paid", customerName: "Tom Jones", quantity: 2, boxName: "Christmas cookie box", pickupDate: "2026-12-21", pickupSlot: "09:30" }],
      listCorporateOrders: async () => [{ id: "c1", reference: "CORP-1", status: "confirmed", companyName: "Acme", contactName: "Lee", quantity: 48, packageName: "Logo cookies x 48", pickupDate: "2026-12-22", pickupSlot: "10:30" }],
    } as unknown as Repository;
    const ics = await buildFeed({ repo: stub, baseUrl: "https://cakes.test", now: NOW });
    const evs = parseIcs(ics);
    expect(evs.map((e) => e.summary)).toEqual([
      "Class: Cake and Sip: Buttercream Florals (3/8)",
      "⚠ Pickup: Sophia, two tier, drip",
      "Box pickup: Tom, 2 x Christmas cookie box",
      "Corporate pickup: Acme, 48 Logo cookies x 48",
    ]);
    expect(ics).not.toContain("Smith");
    expect(ics).not.toContain("sophia@example.com");
    expect(ics).not.toContain("0400111222");
    expect(ics).not.toContain("Unpaid");
    expect(unfold(ics).join("\n")).toContain("ALLERGIES: Peanuts");
    expect(unfold(ics).join("\n")).toContain("https://cakes.test/admin/orders/o1");
    expect(ics).toContain("1 guest(s) with allergies");
  });
});

describe("busy days from Google Calendar", () => {
  const GURL = "https://calendar.google.com/calendar/ical/emily%40gmail.com/private-abc/basic.ics";
  const feed = (body: string, status = 200): Fetcher => async () => new Response(body, { status });
  const ICS = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "SUMMARY:Away",
    "DTSTART;VALUE=DATE:20261224",
    "DTEND;VALUE=DATE:20261226",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "SUMMARY:Holiday",
    "DTSTART;VALUE=DATE:20261230",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  it("refuses addresses that aren't Google Calendar", async () => {
    await expect(saveGoogleCalendar(repo, "https://example.com/cal.ics", "busy")).rejects.toThrow(/calendar.google.com/);
    await expect(saveGoogleCalendar(repo, GURL, " , ")).rejects.toThrow(/at least one word/);
  });

  it("replaces only the synced days, keeps hand-set ones, and records the result", async () => {
    await repo.addDayOff({ date: "2026-12-30", note: "Hand set" });
    await saveGoogleCalendar(repo, GURL, "away, holiday");
    const r = await syncGoogleCalendar({ repo, now: NOW }, feed(ICS));
    expect(r).toEqual({ ok: true, count: 3 });
    let off = await repo.listDaysOff();
    expect(off.map((d) => [d.date, d.source])).toEqual([
      ["2026-12-24", "google"],
      ["2026-12-25", "google"],
      ["2026-12-30", "manual"],
    ]);
    // A re-sync with the trip removed clears it, and leaves the hand-set day.
    await syncGoogleCalendar({ repo, now: NOW }, feed("BEGIN:VCALENDAR\r\nEND:VCALENDAR"));
    off = await repo.listDaysOff();
    expect(off.map((d) => d.date)).toEqual(["2026-12-30"]);
    const s = await repo.getCalendarSync();
    expect(s.lastSyncAt).toBe(NOW.toISOString());
    expect(s.lastSyncError).toBe("");
    // Keeping the address while changing the words.
    await saveGoogleCalendar(repo, "__keep__", "busy");
    expect((await repo.getCalendarSync()).googleIcsUrl).toBe(GURL);
  });

  it("saves problems instead of throwing, and keeps the last good days", async () => {
    await saveGoogleCalendar(repo, GURL, "away");
    await syncGoogleCalendar({ repo, now: NOW }, feed(ICS));
    const bad = await syncGoogleCalendar({ repo, now: NOW }, feed("nope", 404));
    expect(bad.ok).toBe(false);
    expect((await repo.getCalendarSync()).lastSyncError).toMatch(/404/);
    expect((await repo.listDaysOff()).length).toBe(2);
    const notCal = await syncGoogleCalendar({ repo, now: NOW }, feed("<html>sign in</html>"));
    expect(notCal.error).toMatch(/did not return a calendar/);
    const huge = await syncGoogleCalendar({ repo, now: NOW }, feed("BEGIN:VCALENDAR\r\n" + "x".repeat(2_100_000)));
    expect(huge.error).toMatch(/too large/);
    const down = await syncGoogleCalendar({ repo, now: NOW }, async () => {
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    });
    expect(down.error).toMatch(/too long/);
  });

  it("blocks synced days for new cake orders", async () => {
    await saveGoogleCalendar(repo, GURL, "away");
    await syncGoogleCalendar({ repo, now: NOW }, feed(ICS));
    const { monthAvailability } = await import("@/lib/services/calendar");
    const month = await monthAvailability(repo, "2026-12", NOW);
    const day = month.days.find((d: { date: string }) => d.date === "2026-12-24");
    expect(day?.state).toBe("day_off");
  });
});

describe("register your interest", () => {
  const req = (email: string, seats = 2) => ({ classTypeId: "class-florals", name: "Ann Lee", email, preferred: "Saturday afternoons", seats });

  it("lists each person once, emails them and Emily", async () => {
    vi.stubEnv("ADMIN_NOTIFY_EMAIL", "emily@example.com");
    expect(await registerInterest(deps(), req("ann@example.com"))).toEqual({ alreadyListed: false });
    expect(await registerInterest(deps(), req("ANN@example.com"))).toEqual({ alreadyListed: true });
    await registerInterest(deps(), req("bo@example.com", 3));
    expect(await repo.listClassInterest({ classTypeId: "class-florals" })).toHaveLength(2);
    expect(sent.filter((e) => e.to === "ann@example.com")[0].subject).toMatch(/on the list/);
    expect(sent.filter((e) => e.to === "emily@example.com").map((e) => e.subject)).toEqual([
      "Interest in Cake and Sip: Buttercream Florals (1 waiting)",
      "Interest in Cake and Sip: Buttercream Florals (2 waiting)",
    ]);
    await expect(registerInterest(deps(), { ...req("x@example.com"), classTypeId: "nope" })).rejects.toThrow(/isn't available/);
    vi.stubEnv("ADMIN_NOTIFY_EMAIL", "");
  });

  it("emails everyone once when a date is added, and retries a failed email", async () => {
    await registerInterest(deps(), req("ann@example.com"));
    await registerInterest(deps(), req("bo@example.com"));
    await registerInterest(deps(), { ...req("cy@example.com"), classTypeId: "class-drip" });
    sent.length = 0;
    const later = await repo.createSession({ id: "a0000000-0000-4000-8000-000000000002", classTypeId: "class-florals", date: addDays("2026-12-12", 21), startTime: "14:00", seats: 8, status: "scheduled", seriesId: null });
    const first = await repo.createSession({ id: "a0000000-0000-4000-8000-000000000001", classTypeId: "class-florals", date: addDays("2026-12-12", 14), startTime: "14:00", seats: 8, status: "scheduled", seriesId: null });
    failNext = true;
    expect(await notifyInterest(deps(), [later, first])).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toBe("A date is open: Cake and Sip: Buttercream Florals");
    expect(sent[0].text).toContain("https://cakes.test/classes/type/class-florals");
    expect(sent[0].text).toContain("Sat, 26 Dec 2026 at 2pm");
    // The failed one is retried next time; nobody gets two; the drip person waits.
    expect(await notifyInterest(deps(), [first])).toBe(1);
    expect(await notifyInterest(deps(), [first])).toBe(0);
    expect(sent.map((e) => e.to).sort()).toEqual(["ann@example.com", "bo@example.com"]);
    expect(await repo.listClassInterest({ pendingOnly: true })).toHaveLength(1);
  });
});
