import { errorResponse, json, lightDeps } from "@/lib/http";
import { runDaily } from "@/lib/services/changes";
import { safeEqual } from "@/lib/services/tokens";

// Runs daily: releases abandoned checkouts, moves the waitlist along and sends
// the scheduled automatic messages. On Netlify the scheduled function in
// netlify/functions/daily-reminders.mts calls it; on Vercel, Vercel Cron does
// (see vercel.json). Both send "Authorization: Bearer <CRON_SECRET>".
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16 || !safeEqual(auth, `Bearer ${secret}`)) {
    return json({ error: "Unauthorised" }, 401);
  }
  try {
    const result = await runDaily(await lightDeps(request));
    return json({ ok: true, ...result });
  } catch (err) {
    return errorResponse(err);
  }
}
