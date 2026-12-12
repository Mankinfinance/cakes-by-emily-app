"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { siteUrl } from "@/lib/config";
import { getRepo } from "@/lib/data";
import type { UploadTarget } from "@/lib/data/repository";
import { canSetVisibility } from "@/lib/domain/visibility";
import { getMailer } from "@/lib/services/email";
import { tryGetPayments } from "@/lib/services/payments";
import { cancelBoxByEmily } from "@/lib/services/boxes";
import { cancelCorporate } from "@/lib/services/corporate";
import { AUTOMATION_KEYS } from "@/lib/domain/types";
import { cancelWithTerms, sendForApproval } from "@/lib/services/changes";
import { acceptPrivate, cancelBooking, cancelClass, cancelPrivate, createSeries, declinePrivate, previewSeries, setCheckIn } from "@/lib/services/classes";
import { notifyInterest } from "@/lib/services/class-interest";
import { calendarFetcher, feedUrl, resetFeed, saveGoogleCalendar, syncGoogleCalendar } from "@/lib/services/google-calendar";
import { googleCalendarSchema } from "@/lib/validation";
import { emailGallery, removeClassPhoto, uploadClassPhoto } from "@/lib/services/gallery";
import { reduceGuests, reduceGuestsPreview } from "@/lib/services/private-reduce";
import {
  advanceStage,
  finishVideoUpload,
  OrderError,
  postUpdate,
  startVideoUpload,
} from "@/lib/services/orders";
import {
  catalogueItemPatchSchema,
  dayOffSchema,
  MAX_PHOTO_BYTES,
  newCatalogueItemSchema,
  peakDateSchema,
  seasonalBoxSchema,
  seriesSchema,
  settingsSchema,
} from "@/lib/validation";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const uuid = z.string().uuid();

async function deps() {
  return { repo: await getRepo(), mailer: getMailer(), baseUrl: siteUrl(), payments: tryGetPayments() };
}

function fail(err: unknown): { ok: false; error: string } {
  if (err instanceof OrderError) return { ok: false, error: err.message };
  if (err instanceof z.ZodError) return { ok: false, error: err.issues[0]?.message ?? "Please check the values." };
  console.error(err);
  return { ok: false, error: "Something went wrong. Please try again." };
}

export async function advanceStageAction(orderId: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await advanceStage(await deps(), uuid.parse(orderId));
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function cancelOrderAction(orderId: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await cancelWithTerms(await deps(), uuid.parse(orderId), "emily");
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function postPhotoUpdateAction(form: FormData): Promise<ActionResult> {
  await requireAdmin();
  try {
    const orderId = uuid.parse(form.get("orderId"));
    const caption = z.string().max(300).parse(form.get("caption") ?? "");
    const file = form.get("photo");
    let photo = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "Photos must be under 4 MB." };
      photo = { bytes: new Uint8Array(await file.arrayBuffer()), contentType: file.type };
    }
    await postUpdate(await deps(), orderId, caption, photo);
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function startVideoUploadAction(
  orderId: string,
  contentType: string,
  size: number,
): Promise<ActionResult<{ path: string; target: UploadTarget }>> {
  await requireAdmin();
  try {
    const data = await startVideoUpload(await deps(), uuid.parse(orderId), contentType, z.number().int().parse(size));
    return { ok: true, data };
  } catch (err) {
    return fail(err);
  }
}

export async function finishVideoUploadAction(orderId: string, path: string, caption: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await finishVideoUpload(await deps(), uuid.parse(orderId), z.string().max(200).parse(path), z.string().max(300).parse(caption));
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function updateItemAction(id: string, patch: unknown): Promise<ActionResult> {
  await requireAdmin();
  try {
    const repo = await getRepo();
    const clean = catalogueItemPatchSchema.parse(patch);
    if (clean.visible !== undefined) {
      const check = canSetVisibility(await repo.listCatalogue(), id, clean.visible);
      if (!check.ok) return { ok: false, error: check.reason };
    }
    await repo.updateCatalogueItem(id, clean);
    revalidatePath("/admin/catalogue");
    revalidatePath("/order");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function addItemAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  try {
    const repo = await getRepo();
    const item = newCatalogueItemSchema.parse(input);
    const all = await repo.listCatalogue();
    const slug = item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "item";
    await repo.createCatalogueItem({
      id: `${item.category.slice(0, 4)}-${slug}-${randomUUID().slice(0, 6)}`,
      category: item.category,
      name: item.name,
      description: "",
      priceCents: item.priceCents,
      priceMode: item.category === "finish" ? "per_tier" : "flat",
      tiers: 1,
      hex: item.category === "colour" ? "#F2C4CE" : null,
      allergens: [],
      visible: false,
      sort: Math.max(0, ...all.map((i) => i.sort)) + 10,
      bondCents: 0,
    });
    revalidatePath("/admin/catalogue");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function saveSettingsAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  try {
    await (await getRepo()).saveSettings(settingsSchema.parse(input));
    revalidatePath("/admin/settings");
    revalidatePath("/order");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function addDayOffAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  try {
    await (await getRepo()).addDayOff(dayOffSchema.parse(input));
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function removeDayOffAction(date: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await (await getRepo()).removeDayOff(dayOffSchema.shape.date.parse(date));
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function upsertPeakAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  try {
    await (await getRepo()).upsertPeakDate(peakDateSchema.parse(input));
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function removePeakAction(date: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await (await getRepo()).removePeakDate(peakDateSchema.shape.date.parse(date));
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// Phase 2 --------------------------------------------------------------------

export async function sendForApprovalAction(form: FormData): Promise<ActionResult> {
  await requireAdmin();
  try {
    const orderId = uuid.parse(form.get("orderId"));
    const note = z.string().max(500).parse(form.get("note") ?? "");
    const file = form.get("sketch");
    let sketch = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "Images must be under 4 MB." };
      sketch = { bytes: new Uint8Array(await file.arrayBuffer()), contentType: file.type };
    }
    await sendForApproval(await deps(), orderId, note, sketch);
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function toggleKitchenAction(kind: "cake" | "box" | "corporate", id: string, done: boolean): Promise<ActionResult> {
  await requireAdmin();
  try {
    const repo = await getRepo();
    if (kind === "cake") await repo.updateOrder(uuid.parse(id), { kitchenDone: z.boolean().parse(done) });
    else if (kind === "box") await repo.updateBoxOrder(uuid.parse(id), { kitchenDone: z.boolean().parse(done) });
    else await repo.setCorporateKitchenDone(uuid.parse(id), z.boolean().parse(done));
    revalidatePath("/admin/kitchen");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

const automationSchema = z.object({
  key: z.enum(AUTOMATION_KEYS),
  enabled: z.boolean(),
  days: z.number().int().min(0).max(400),
});

export async function saveAutomationAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  try {
    await (await getRepo()).saveAutomation(automationSchema.parse(input));
    revalidatePath("/admin/automations");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function removeWaitlistAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await (await getRepo()).setWaitlistStatus(uuid.parse(id), "removed");
    revalidatePath("/admin/waitlist");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function saveBoxAction(id: string | null, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  try {
    const repo = await getRepo();
    const box = seasonalBoxSchema.parse(input);
    if (id) {
      const existing = await repo.getBox(uuid.parse(id));
      if (!existing) return { ok: false, error: "That box no longer exists." };
      if (box.cap < existing.sold) return { ok: false, error: `${existing.sold} are already sold, so the cap can't go below that.` };
      await repo.updateBox(existing.id, box);
    } else {
      await repo.createBox({ ...box, id: randomUUID(), sold: 0, photoPath: null });
    }
    revalidatePath("/admin/boxes");
    revalidatePath("/boxes");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function boxOrderAction(id: string, action: "collected" | "cancel"): Promise<ActionResult> {
  await requireAdmin();
  try {
    const repo = await getRepo();
    const bo = await repo.getBoxOrderById(uuid.parse(id));
    if (!bo) return { ok: false, error: "Pre-order not found." };
    if (action === "collected") {
      if (bo.status !== "paid") return { ok: false, error: "Only paid pre-orders can be marked collected." };
      await repo.updateBoxOrder(bo.id, { status: "collected" });
    } else {
      await cancelBoxByEmily(await deps(), bo.id);
    }
    revalidatePath("/admin/boxes");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function voidVoucherAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await (await getRepo()).setVoucherStatus(uuid.parse(id), "void");
    revalidatePath("/admin/vouchers");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// Phase 3 ---------------------------------------------------------------------

export async function updateCorporatePackageAction(id: string, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  try {
    const patch = z
      .object({ name: z.string().trim().min(1).max(80).optional(), priceCents: z.number().int().min(0).max(1_000_000).optional(), visible: z.boolean().optional() })
      .parse(input);
    await (await getRepo()).updateCorporatePackage(z.string().regex(/^[a-z0-9-]{1,60}$/).parse(id), patch);
    revalidatePath("/admin/corporate");
    revalidatePath("/corporate");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function corporateStatusAction(id: string, action: "ready" | "collected" | "cancel"): Promise<ActionResult> {
  await requireAdmin();
  try {
    const repo = await getRepo();
    const ok =
      action === "ready"
        ? await repo.setCorporateStatus(uuid.parse(id), "ready", ["confirmed"])
        : action === "collected"
          ? await repo.setCorporateStatus(uuid.parse(id), "collected", ["confirmed", "ready"])
          : (await cancelCorporate(await deps(), uuid.parse(id)), true);
    if (!ok) return { ok: false, error: "That change isn't possible for this order now." };
    revalidatePath("/admin/corporate");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function reviewStatusAction(id: string, status: "approved" | "hidden" | "pending"): Promise<ActionResult> {
  await requireAdmin();
  try {
    const repo = await getRepo();
    const review = (await repo.listReviews()).find((r) => r.id === uuid.parse(id));
    if (!review) return { ok: false, error: "Review not found." };
    if (status === "approved" && !review.consentToPublish) return { ok: false, error: "This customer didn't agree to their review being published." };
    await repo.setReviewStatus(review.id, status);
    revalidatePath("/admin/reviews");
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function updateClassTypeAction(id: string, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  try {
    const patch = z
      .object({ priceCents: z.number().int().min(0).max(100_000).optional(), visible: z.boolean().optional(), minGuests: z.number().int().min(1).max(50).optional() })
      .parse(input);
    await (await getRepo()).updateClassType(z.string().regex(/^[a-z0-9-]{1,60}$/).parse(id), patch);
    revalidatePath("/admin/classes");
    revalidatePath("/classes");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function seriesAction(input: unknown, create: boolean): Promise<ActionResult<{ dates: { date: string; skipped: boolean }[] }>> {
  await requireAdmin();
  try {
    const repo = await getRepo();
    const parsed = seriesSchema.parse(input);
    const dates = await previewSeries(repo, parsed);
    if (create) {
      const created = await createSeries({ repo }, parsed);
      // Tell everyone who registered interest in this class that a date is open.
      await notifyInterest(await deps(), created);
      revalidatePath("/admin/classes");
      revalidatePath("/classes");
    }
    return { ok: true, data: { dates } };
  } catch (err) {
    return fail(err);
  }
}

export async function sessionSeatsAction(id: string, seats: number): Promise<ActionResult> {
  await requireAdmin();
  try {
    const repo = await getRepo();
    const s = await repo.getSession(uuid.parse(id));
    if (!s) return { ok: false, error: "Class not found." };
    const n = z.number().int().min(1).max(50).parse(seats);
    if (n < s.booked) return { ok: false, error: `${s.booked} seats are already booked.` };
    await repo.updateSession(s.id, { seats: n });
    revalidatePath(`/admin/classes/${s.id}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function cancelClassAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await cancelClass(await deps(), uuid.parse(id));
    revalidatePath("/admin/classes", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function cancelBookingAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await cancelBooking(await deps(), uuid.parse(id));
    revalidatePath("/admin/classes", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function checkInAction(bookingId: string, guestIndex: number, checkedIn: boolean): Promise<ActionResult> {
  await requireAdmin();
  try {
    await setCheckIn(await getRepo(), uuid.parse(bookingId), z.number().int().min(0).max(5).parse(guestIndex), z.boolean().parse(checkedIn));
    revalidatePath("/admin/classes", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function privateAction(id: string, action: "accept" | "decline"): Promise<ActionResult> {
  await requireAdmin();
  try {
    if (action === "accept") await acceptPrivate(await deps(), uuid.parse(id));
    else await declinePrivate(await deps(), uuid.parse(id));
    revalidatePath("/admin/classes/private");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// Phase 4 ---------------------------------------------------------------------

export async function uploadClassPhotoAction(form: FormData): Promise<ActionResult> {
  await requireAdmin();
  try {
    const sessionId = uuid.parse(form.get("sessionId"));
    const caption = z.string().max(200).parse(form.get("caption") ?? "");
    const file = form.get("photo");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a photo." };
    if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "Photos must be under 4 MB." };
    await uploadClassPhoto(await deps(), sessionId, { bytes: new Uint8Array(await file.arrayBuffer()), contentType: file.type }, caption);
    revalidatePath(`/admin/classes/${sessionId}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteClassPhotoAction(photoId: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await removeClassPhoto(await deps(), uuid.parse(photoId));
    revalidatePath("/admin/classes", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function emailGalleryAction(sessionId: string): Promise<ActionResult<{ sent: number }>> {
  await requireAdmin();
  try {
    return { ok: true, data: { sent: await emailGallery(await deps(), uuid.parse(sessionId)) } };
  } catch (err) {
    return fail(err);
  }
}

export async function cancelPrivateAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  try {
    await cancelPrivate(await deps(), uuid.parse(id));
    revalidatePath("/admin/classes/private");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// Fewer guests for a private class -------------------------------------------

const reduceInput = z.object({ id: uuid, guests: z.number().int().min(1).max(50), waive: z.boolean() });

export async function previewReduceGuestsAction(
  id: string,
  guests: number,
  waive: boolean,
): Promise<ActionResult<{ ok: boolean; problem: string | null; summary: string; refundCents: number }>> {
  await requireAdmin();
  try {
    const input = reduceInput.parse({ id, guests, waive });
    const d = await deps();
    const r = await d.repo.getPrivateRequest(input.id);
    if (!r) return { ok: false, error: "Request not found." };
    const { quote } = await reduceGuestsPreview(d, r, input.guests, { by: "emily", waive: input.waive });
    return { ok: true, data: { ok: quote.ok, problem: quote.problem, summary: quote.summary, refundCents: quote.refundCents } };
  } catch (err) {
    return fail(err);
  }
}

export async function reduceGuestsAction(id: string, guests: number, waive: boolean): Promise<ActionResult<{ summary: string }>> {
  await requireAdmin();
  try {
    const input = reduceInput.parse({ id, guests, waive });
    const rec = await reduceGuests(await deps(), input.id, input.guests, { by: "emily", waive: input.waive });
    revalidatePath("/admin/classes/private");
    return { ok: true, data: { summary: rec.summary } };
  } catch (err) {
    return fail(err);
  }
}

// Phase 5 -------------------------------------------------------------------

export async function sendSetupTestEmailAction(): Promise<ActionResult<{ to: string }>> {
  await requireAdmin();
  const { sendSetupTestEmail } = await import("@/lib/services/setup");
  const r = await sendSetupTestEmail();
  return "error" in r ? { ok: false, error: r.error } : { ok: true, data: { to: r.to } };
}

// Google Calendar --------------------------------------------------------------------

export async function resetCalendarFeedAction(): Promise<ActionResult<{ url: string }>> {
  await requireAdmin();
  try {
    const d = await deps();
    await resetFeed(d.repo);
    revalidatePath("/admin/calendar");
    return { ok: true, data: { url: await feedUrl(d.repo, d.baseUrl) } };
  } catch (err) {
    return fail(err);
  }
}

export async function saveGoogleCalendarAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  try {
    const parsed = googleCalendarSchema.parse(input);
    const repo = await getRepo();
    await saveGoogleCalendar(repo, parsed.url, parsed.keywords);
    revalidatePath("/admin/calendar");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function syncGoogleCalendarAction(): Promise<ActionResult<{ count: number }>> {
  await requireAdmin();
  try {
    const repo = await getRepo();
    const r = await syncGoogleCalendar({ repo }, calendarFetcher());
    revalidatePath("/admin/calendar");
    revalidatePath("/admin/settings");
    if (!r.ok) return { ok: false, error: r.error ?? "Could not sync." };
    return { ok: true, data: { count: r.count } };
  } catch (err) {
    return fail(err);
  }
}
