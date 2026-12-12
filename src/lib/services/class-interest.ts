// "Register your interest" for classes with no dates yet. Emily sees how many
// people are waiting per class; when she adds a date, each of them gets one
// email with a link to book.

import { randomUUID } from "node:crypto";
import type { ClassSession } from "../domain/types";
import type { ClassInterestRequest } from "../validation";
import { adminEmail, OrderError, type LightDeps } from "./common";
import { classDateOpenEmail, classInterestAlertEmail, classInterestReceivedEmail, sendSafely } from "./email";

export const classTypeLink = (baseUrl: string, typeId: string) => `${baseUrl}/classes/type/${typeId}`;

export async function registerInterest(deps: LightDeps, req: ClassInterestRequest) {
  const type = (await deps.repo.listClassTypes()).find((t) => t.id === req.classTypeId && t.visible);
  if (!type) throw new OrderError("That class isn't available.", 404);
  const email = req.email.trim().toLowerCase();
  const existing = await deps.repo.listClassInterest({ classTypeId: type.id, pendingOnly: true });
  if (existing.some((i) => i.email.toLowerCase() === email)) {
    return { alreadyListed: true };
  }
  const row = await deps.repo.addClassInterest({
    id: randomUUID(),
    classTypeId: type.id,
    name: req.name.trim(),
    email,
    preferred: req.preferred.trim(),
    seats: req.seats,
  });
  await sendSafely(deps.mailer, classInterestReceivedEmail(row, type));
  const to = adminEmail();
  if (to) await sendSafely(deps.mailer, classInterestAlertEmail(row, type, existing.length + 1, `${deps.baseUrl}/admin/classes`, to));
  return { alreadyListed: false };
}

/**
 * After Emily adds dates: email everyone still waiting for those classes, once each,
 * pointing to the first new date. Safe to run again.
 */
export async function notifyInterest(deps: LightDeps, sessions: ClassSession[]): Promise<number> {
  const types = await deps.repo.listClassTypes();
  let sent = 0;
  const byType = new Map<string, ClassSession>();
  for (const s of [...sessions].sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))) {
    if (s.status === "scheduled" && !byType.has(s.classTypeId)) byType.set(s.classTypeId, s);
  }
  for (const [typeId, session] of byType) {
    const type = types.find((t) => t.id === typeId);
    if (!type) continue;
    for (const person of await deps.repo.listClassInterest({ classTypeId: typeId, pendingOnly: true })) {
      if (!(await deps.repo.claimInterestNotice(person.id, session.id))) continue;
      if (await sendSafely(deps.mailer, classDateOpenEmail(person, type, session, classTypeLink(deps.baseUrl, typeId)))) sent++;
      else await deps.repo.releaseInterestNotice(person.id);
    }
  }
  return sent;
}
