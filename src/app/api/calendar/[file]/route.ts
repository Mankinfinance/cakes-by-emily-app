import { lightDeps } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/http";
import { buildFeed, feedTokenValid } from "@/lib/services/google-calendar";

// Emily's private calendar feed: /api/calendar/<token>.ics. Google Calendar
// subscribes to it by URL and checks back every few hours.
export async function GET(request: Request, { params }: RouteContext<"/api/calendar/[file]">) {
  if (!rateLimit(`calendar:${clientIp(request)}`, 60, 10 * 60_000)) return new Response("Too many requests", { status: 429 });
  const { file } = await params;
  const token = file.endsWith(".ics") ? file.slice(0, -4) : file;
  const deps = await lightDeps(request);
  if (!(await feedTokenValid(deps.repo, token))) return new Response("Not found", { status: 404 });
  const body = await buildFeed(deps);
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="layered-orders.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
