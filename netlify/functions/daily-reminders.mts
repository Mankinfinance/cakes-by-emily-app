// Netlify scheduled function: calls the reminders job once a day at 22:00 UTC
// (9am Sydney in summer, 8am in winter), the same time as the Vercel cron.
import type { Config } from "@netlify/functions";

export default async function handler(): Promise<Response> {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.error("daily-reminders: URL or CRON_SECRET is not set");
    return new Response("Not configured", { status: 500 });
  }
  const res = await fetch(`${base}/api/cron/reminders`, {
    headers: { authorization: `Bearer ${secret}` },
  });
  const body = await res.text();
  console.log(`daily-reminders: ${res.status} ${body.slice(0, 500)}`);
  return new Response(body, { status: res.status });
}

export const config: Config = {
  schedule: "0 22 * * *",
};
