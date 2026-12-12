import { expect, test, type Page } from "@playwright/test";

// Classes that go somewhere when clicked (class pages, booking, register interest)
// and Emily's Google Calendar (private feed out, busy days in).
// Memory adapter, test checkout, test Google Calendar.

function sydneyToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function openDay(from: string): string {
  let d = from;
  while (new Date(`${d}T00:00:00Z`).getUTCDay() === 1) d = addDays(d, 1);
  return d;
}
// Well clear of the other specs' dates.
const TODAY = sydneyToday();
const FLORALS_DATE = openDay(addDays(TODAY, 150));
const KIDS_DATE = openDay(addDays(TODAY, 160));

async function adminLogin(page: Page) {
  await page.request.post("/api/test-login");
}
async function emailsTo(page: Page, to: string): Promise<{ subject: string; text: string }[]> {
  return (await page.request.get(`/api/test-outbox?to=${encodeURIComponent(to)}`)).json();
}
async function addClass(page: Page, type: string, date: string) {
  await page.goto("/admin/classes");
  await page.getByTestId("series-type").selectOption(type);
  await page.getByTestId("series-date").fill(date);
  await page.getByTestId("series-time").fill("14:00");
  await page.getByTestId("series-count").fill("1");
  await page.getByTestId("series-create").click();
  await expect(page.getByTestId("series-msg")).toHaveText("Added 1 class.");
}

test.describe.serial("classes and Google Calendar", () => {
  test("every class card opens its page, and a class with no dates takes interest", async ({ page }) => {
    await page.goto("/classes");
    for (const id of ["class-florals", "class-drip", "class-kids"]) {
      await expect(page.getByTestId(`type-${id}`).locator("img")).toHaveCount(1);
    }
    await page.getByTestId("type-class-kids").click();
    await expect(page).toHaveURL(/\/classes\/type\/class-kids$/);
    await expect(page.getByTestId("class-title")).toHaveText("Kids' Cupcake Class");
    await expect(page.getByTestId("no-sessions")).toBeVisible();
    await expect(page.getByTestId("type-private-link")).toHaveAttribute("href", "/classes/private");

    const form = page.getByTestId("interest-form");
    await form.getByLabel("Your name").fill("Kim Parent");
    await form.getByLabel("Email").fill("kim.parent@example.com");
    await form.getByLabel("Preferred days and times").fill("School holidays, mornings");
    await form.getByLabel("Seats").selectOption("3");
    await page.getByTestId("interest-submit").click();
    await expect(page.getByTestId("interest-done")).toContainText("You're on the list");
    expect((await emailsTo(page, "kim.parent@example.com"))[0].subject).toBe("You're on the list for Kids' Cupcake Class");

    // At phone width the page fits.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("Emily sees who's waiting, adds a date, and they're emailed a link that books", async ({ page }) => {
    await adminLogin(page);
    await page.goto("/admin/classes");
    await expect(page.getByTestId("interest-class-kids")).toContainText("Kids' Cupcake Class: 1 waiting, 3 seats");
    await expect(page.getByTestId("interest-class-kids")).toContainText("School holidays, mornings");
    await addClass(page, "class-kids", KIDS_DATE);
    await page.reload();
    await expect(page.getByTestId("class-interest")).toContainText("Nobody is waiting right now.");

    const mail = (await emailsTo(page, "kim.parent@example.com")).find((m) => m.subject.startsWith("A date is open"));
    expect(mail).toBeTruthy();
    const link = /https?:\/\/[^\s]+\/classes\/type\/class-kids/.exec(mail!.text)![0];
    await page.goto(new URL(link).pathname);
    await expect(page.getByTestId("type-sessions").locator("li")).toHaveCount(1);
    await expect(page.getByTestId("interest-form")).toHaveCount(0);
  });

  test("a sip class books from the card, through checkout, to a ticket", async ({ page }) => {
    await adminLogin(page);
    await addClass(page, "class-florals", FLORALS_DATE);

    await page.goto("/classes");
    await page.getByTestId("type-class-florals").click();
    const row = page.locator('[data-testid^="session-"]').last();
    await expect(row.getByTestId("seats-left")).toHaveText("8 seats left");
    await row.getByTestId("book-session").click();
    await page.getByTestId("class-seats").selectOption("2");
    await page.getByTestId("guest-name-0").fill("Ava");
    await page.getByTestId("guest-name-1").fill("Bea");
    await page.getByTestId("guest-allergies-1").fill("Sesame");
    await page.getByTestId("class-contact").fill("Ava Friend");
    await page.getByTestId("class-email").fill("ava.friend@example.com");
    await page.getByTestId("class-phone").fill("0400 123 456");
    await page.getByTestId("class-terms").check();
    await expect(page.getByTestId("class-pay")).toBeDisabled(); // 18+ for a class with wine
    await page.getByTestId("class-adult").check();
    await expect(page.getByTestId("class-total")).toHaveText("$190");
    await page.getByTestId("class-pay").click();
    await expect(page).toHaveURL(/\/checkout\/test/);
    await page.getByTestId("test-pay").click();
    await expect(page.getByTestId("ticket-status")).toHaveText("Booked");
    await expect(page.getByTestId("ticket-guests")).toContainText("Allergies: Sesame");
  });

  test("Emily's private calendar feed lists classes and resets", async ({ page }) => {
    await adminLogin(page);
    await page.goto("/admin/calendar");
    const url = await page.getByTestId("feed-url").inputValue();
    expect(url).toMatch(/\/api\/calendar\/[A-Za-z0-9_-]{43}\.ics$/);
    const path = new URL(url).pathname;
    const res = await page.request.get(path);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/calendar");
    const body = (await res.text()).replace(/\r\n /g, "");
    expect(body).toContain("BEGIN:VCALENDAR");
    expect(body).toContain("SUMMARY:Class: Cake and Sip: Buttercream Florals (2/8)");
    expect(body).toContain("1 guest(s) with allergies");
    expect(body).not.toContain("ava.friend@example.com");

    page.once("dialog", (d) => d.accept());
    await page.getByTestId("reset-feed").click();
    await expect(page.getByTestId("calendar-message")).toContainText("New link made");
    const fresh = await page.getByTestId("feed-url").inputValue();
    expect(fresh).not.toBe(url);
    expect((await page.request.get(path)).status()).toBe(404);
    expect((await page.request.get(new URL(fresh).pathname)).status()).toBe(200);
    expect((await page.request.get("/api/calendar/not-a-token.ics")).status()).toBe(404);
  });

  test("busy days sync from Google Calendar and close those dates", async ({ page }) => {
    await adminLogin(page);
    await page.goto("/admin/calendar");
    await page.getByTestId("google-url").fill("https://evil.example/calendar.ics");
    await page.getByTestId("save-google").click();
    await expect(page.getByTestId("calendar-message")).toContainText("calendar.google.com");

    await page.getByTestId("google-url").fill("https://calendar.google.com/calendar/ical/test%40example.com/private-test/basic.ics");
    await page.getByTestId("save-google").click();
    await expect(page.getByTestId("calendar-message")).toHaveText("Saved.");
    await page.reload();
    await page.getByTestId("sync-google").click();
    // The test calendar has a two-day "Family holiday" and a timed "Dentist" (not blocked).
    await expect(page.getByTestId("calendar-message")).toHaveText("Synced: 2 busy day(s) blocked.");
    await page.reload();
    await expect(page.getByTestId("sync-status")).toContainText("2 busy day(s) blocked");

    await page.goto("/admin/settings");
    await expect(page.getByText("From Google Calendar")).toHaveCount(2);

    // Customers can't pick those days.
    const day = addDays(TODAY, 10);
    const month = day.slice(0, 7);
    const avail = await (await page.request.get(`/api/availability?month=${month}`)).json();
    const d = avail.days.find((x: { date: string }) => x.date === day);
    expect(d.bookable).toBe(false);

    // Stop syncing opens those days again (and leaves the shared test data clean).
    await page.goto("/admin/calendar");
    page.once("dialog", (dlg) => dlg.accept());
    await page.getByTestId("stop-google").click();
    await expect(page.getByTestId("calendar-message")).toContainText("Stopped syncing");
    const after = await (await page.request.get(`/api/availability?month=${month}`)).json();
    expect(after.days.find((x: { date: string }) => x.date === day).state).not.toBe("day_off");
  });
});
