import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { lightDeps } from "@/lib/http";
import { feedUrl } from "@/lib/services/google-calendar";
import { CalendarPanel } from "./CalendarPanel";

export const metadata: Metadata = { title: "Google Calendar" };

export default async function CalendarAdmin() {
  await requireAdmin();
  const d = await lightDeps();
  const [url, sync] = await Promise.all([feedUrl(d.repo, d.baseUrl), d.repo.getCalendarSync()]);
  return (
    <div className="grid gap-6">
      <h1 className="font-serif text-3xl">Google Calendar</h1>
      <CalendarPanel
        feedUrl={url}
        googleUrlSaved={!!sync.googleIcsUrl}
        keywords={sync.busyKeywords}
        lastSyncAt={sync.lastSyncAt}
        lastSyncCount={sync.lastSyncCount}
        lastSyncError={sync.lastSyncError}
      />
    </div>
  );
}
