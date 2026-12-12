-- Class interest and Google Calendar:
--   * customers can register interest in a class that has no dates yet; Emily is
--     told how many, and everyone is emailed once when she adds a date
--   * days off can come from Emily's Google Calendar (source 'google'), kept apart
--     from the days she sets by hand so a re-sync only replaces its own
--   * one private row holds the calendar settings: the feed link version and the
--     secret iCal address of her Google Calendar (never shown on public pages)
-- Run after 20261113000000_gaps.sql.

-- Register interest -------------------------------------------------------------------
create table public.class_interest (
  id uuid primary key,
  class_type_id text not null references public.class_types (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254),
  preferred text not null default '' check (char_length(preferred) <= 300),
  seats integer not null check (seats between 1 and 10),
  notified_at timestamptz,
  notified_session_id uuid,
  created_at timestamptz not null default now()
);
create index class_interest_type_idx on public.class_interest (class_type_id, notified_at);
alter table public.class_interest enable row level security;
create policy "admins manage class interest" on public.class_interest
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Days off from Google Calendar --------------------------------------------------------
alter table public.days_off
  add column source text not null default 'manual' check (source in ('manual','google'));

-- Calendar settings (one row) -------------------------------------------------------------
create table public.calendar_sync (
  id integer primary key default 1 check (id = 1),
  feed_version integer not null default 1 check (feed_version >= 1),
  google_ics_url text not null default '' check (char_length(google_ics_url) <= 1000),
  busy_keywords text not null default 'busy, off, away, holiday' check (char_length(busy_keywords) <= 300),
  last_sync_at timestamptz,
  last_sync_count integer not null default 0,
  last_sync_error text not null default '' check (char_length(last_sync_error) <= 500),
  updated_at timestamptz not null default now()
);
alter table public.calendar_sync enable row level security;
create policy "admins manage calendar sync" on public.calendar_sync
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
insert into public.calendar_sync (id) values (1) on conflict (id) do nothing;
