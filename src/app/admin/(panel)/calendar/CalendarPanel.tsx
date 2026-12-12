"use client";

import { useState, useTransition } from "react";
import { resetCalendarFeedAction, saveGoogleCalendarAction, syncGoogleCalendarAction } from "../actions";

interface Props {
  feedUrl: string;
  googleUrlSaved: boolean;
  keywords: string;
  lastSyncAt: string | null;
  lastSyncCount: number;
  lastSyncError: string;
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-AU", { timeZone: "Australia/Sydney", dateStyle: "medium", timeStyle: "short" });

export function CalendarPanel(p: Props) {
  const [url, setUrl] = useState(p.feedUrl);
  const [copied, setCopied] = useState(false);
  const [gUrl, setGUrl] = useState("");
  const [kws, setKws] = useState(p.keywords);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <section className="card grid gap-4 p-5" data-testid="feed-panel">
        <div>
          <h2 className="font-serif text-xl">Orders and classes in your Google Calendar</h2>
          <p className="mt-1 text-sm text-muted">
            Every paid cake pickup, class, seasonal box and corporate order appears as an event, with first names only and any allergies flagged.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input className="field flex-1 font-mono text-xs" readOnly value={url} aria-label="Your private calendar link" data-testid="feed-url" onFocus={(e) => e.target.select()} />
          <button type="button" className="btn btn-primary" onClick={copy} data-testid="copy-feed">
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Copy the link above.</li>
          <li>
            Open Google Calendar on a computer (calendar.google.com). On the left, next to <strong>Other calendars</strong>, click <strong>+</strong>.
          </li>
          <li>
            Choose <strong>From URL</strong>, paste the link and click <strong>Add calendar</strong>.
          </li>
          <li>It appears as &ldquo;Layered orders&rdquo; on your phone too.</li>
        </ol>
        <p className="text-xs text-muted">
          Google checks subscribed calendars every few hours, so a new order can take a while to show. Keep this link private: anyone with it can see your
          pickups. If it is ever shared by mistake, reset it and add the new link instead.
        </p>
        <button
          type="button"
          className="btn btn-ghost justify-self-start"
          disabled={pending}
          data-testid="reset-feed"
          onClick={() =>
            start(async () => {
              if (!confirm("Reset the link? The old link stops working and you'll need to add the new one to Google Calendar.")) return;
              const r = await resetCalendarFeedAction();
              if (r.ok && r.data) {
                setUrl(r.data.url);
                setMessage({ ok: true, text: "New link made. Add it to Google Calendar and remove the old one." });
              } else if (!r.ok) setMessage({ ok: false, text: r.error });
            })
          }
        >
          Reset link
        </button>
      </section>

      <section className="card grid gap-4 p-5" data-testid="busy-panel">
        <div>
          <h2 className="font-serif text-xl">Block busy days from your Google Calendar</h2>
          <p className="mt-1 text-sm text-muted">
            All-day events with these words in the title (for example &ldquo;Away&rdquo; or &ldquo;Day off&rdquo;) are closed for new orders. Checked every
            morning, or press Sync now.
          </p>
        </div>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>In Google Calendar, open Settings, then click your calendar&apos;s name on the left.</li>
          <li>
            Scroll to <strong>Integrate calendar</strong> and copy the <strong>Secret address in iCal format</strong>.
          </li>
          <li>Paste it below and save. It is kept private and never shown on the website.</li>
        </ol>
        <label>
          <span className="label">Secret address in iCal format</span>
          <input
            className="field font-mono text-xs"
            type="url"
            placeholder={p.googleUrlSaved ? "Saved. Paste a new one to replace it." : "https://calendar.google.com/calendar/ical/.../basic.ics"}
            value={gUrl}
            onChange={(e) => setGUrl(e.target.value)}
            data-testid="google-url"
          />
        </label>
        <label>
          <span className="label">Words that mean you&apos;re busy</span>
          <input className="field" value={kws} onChange={(e) => setKws(e.target.value)} data-testid="busy-keywords" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-primary"
            disabled={pending || (!gUrl && !p.googleUrlSaved)}
            data-testid="save-google"
            onClick={() =>
              start(async () => {
                const r = await saveGoogleCalendarAction({ url: gUrl || "__keep__", keywords: kws });
                setMessage(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.error });
                if (r.ok) setGUrl("");
              })
            }
          >
            Save
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={pending || !p.googleUrlSaved}
            data-testid="sync-google"
            onClick={() =>
              start(async () => {
                const r = await syncGoogleCalendarAction();
                setMessage(r.ok ? { ok: true, text: `Synced: ${r.data?.count ?? 0} busy day(s) blocked.` } : { ok: false, text: r.error });
              })
            }
          >
            Sync now
          </button>
          {p.googleUrlSaved && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={pending}
              data-testid="stop-google"
              onClick={() =>
                start(async () => {
                  if (!confirm("Stop syncing? The days copied from Google Calendar will open again.")) return;
                  const r = await saveGoogleCalendarAction({ url: "", keywords: kws });
                  setMessage(r.ok ? { ok: true, text: "Stopped syncing. Days from Google Calendar have been removed." } : { ok: false, text: r.error });
                })
              }
            >
              Stop syncing
            </button>
          )}
        </div>
        <p className="text-sm text-muted" data-testid="sync-status">
          {p.lastSyncAt ? `Last synced ${when(p.lastSyncAt)}: ${p.lastSyncCount} busy day(s) blocked.` : "Not synced yet."}
          {p.lastSyncError && <span className="block text-rose">Last problem: {p.lastSyncError}</span>}
        </p>
        <p className="text-xs text-muted">Synced days show under Settings, Days off, marked &ldquo;From Google Calendar&rdquo;. Orders already booked are not affected.</p>
      </section>

      {message && (
        <p className={`rounded-xl px-4 py-3 text-sm ${message.ok ? "bg-[#e5f4e4]" : "bg-blush"}`} role="status" data-testid="calendar-message">
          {message.text}
        </p>
      )}
    </>
  );
}
