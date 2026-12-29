-- Arizona Pet Waste field desk (crew app, office, truck link).
-- Run once AFTER schema.sql: Supabase dashboard > SQL Editor > New query > paste all of this > Run. Safe to run again.
-- Only the website server (secret key) reads or writes these tables. Row level security is on with no public rules,
-- so a browser with the public key cannot read any of it.

-- Team. Only emails on this list can get a staff sign in code.
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  email text not null unique,
  name text not null,
  phone text,
  role text not null default 'scooper' check (role in ('owner', 'office', 'scooper')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.staff enable row level security;

-- The first owner. Change the email if the owner signs in with a different one.
insert into public.staff (email, name, role) values ('info@arizonapetwaste.com', 'Joe', 'owner') on conflict (email) do nothing;

-- Default service day for each area (0 Sunday to 6 Saturday). New sign ups in that area get this day.
create table if not exists public.area_days (
  area text primary key,
  day smallint not null check (day between 0 and 6),
  updated_at timestamptz not null default now()
);
alter table public.area_days enable row level security;

-- Route fields on each customer.
alter table public.customers add column if not exists lat double precision;
alter table public.customers add column if not exists lng double precision;
-- When the crew's own GPS confirmed the pin (lat, lng) at a finished visit. Empty: the pin is a lookup, not yet confirmed.
alter table public.customers add column if not exists pin_at timestamptz;
alter table public.customers add column if not exists service_day smallint check (service_day between 0 and 6);
alter table public.customers add column if not exists service_day2 smallint check (service_day2 between 0 and 6);
alter table public.customers add column if not exists eow_week smallint check (eow_week in (0, 1));
alter table public.customers add column if not exists stop_order int;
alter table public.customers add column if not exists scooper_id uuid references public.staff (id) on delete set null;
alter table public.customers add column if not exists pause_from date;
alter table public.customers add column if not exists pause_until date;
alter table public.customers add column if not exists office_notes text;
-- Who changed the yard notes (office_notes) last and when (Dec 15, 2026, patch-2026-12-15-yard-notes.sql).
alter table public.customers add column if not exists office_notes_at timestamptz;
alter table public.customers add column if not exists office_notes_by uuid references public.staff (id) on delete set null;
-- How long it had been since the last cleanup when they signed up (Joe, Nov 23, 2026). Book now asks every home.
-- The owner reads it in the New booking email and the crew on the stop card of the first visit. No fee hangs on it.
alter table public.customers add column if not exists last_cleanup text check (last_cleanup is null or last_cleanup in ('week', '1to4w', '1to3m', '3mplus', 'unsure'));
-- Dates the customer skipped from My Yard (4 free skips a year).
alter table public.customers add column if not exists skips date[] not null default '{}';
create index if not exists customers_service_day_idx on public.customers (service_day);

-- One route per scooper per day.
create table if not exists public.routes (
  id bigint generated always as identity primary key,
  day date not null,
  staff_id uuid not null references public.staff (id) on delete cascade,
  status text not null default 'planned' check (status in ('planned', 'live', 'done')),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  unique (day, staff_id)
);
alter table public.routes enable row level security;

-- One stop per customer per visit day.
create table if not exists public.stops (
  id bigint generated always as identity primary key,
  route_id bigint not null references public.routes (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  day date not null,
  position int not null default 0,
  status text not null default 'scheduled' check (status in ('scheduled', 'on_the_way', 'here', 'done', 'skipped', 'cant')),
  reason text,
  note text,
  photo_path text,
  no_photo boolean not null default false,
  code text not null unique,
  on_way_at timestamptz,
  arrived_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  unique (day, customer_id)
);
create index if not exists stops_route_idx on public.stops (route_id, position);
create index if not exists stops_customer_idx on public.stops (customer_id, day desc);
alter table public.stops enable row level security;

-- GPS points while a route is live. Kept 30 days (the night before run deletes older points).
create table if not exists public.positions (
  id bigint generated always as identity primary key,
  route_id bigint not null references public.routes (id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  accuracy real,
  speed real,
  heading real,
  at timestamptz not null default now()
);
create index if not exists positions_route_idx on public.positions (route_id, at desc);
alter table public.positions enable row level security;

-- Every text and email we send or plan to send. Until Twilio is approved, texts wait here as "queued"
-- and staff send them from the business phone with one tap, then mark them sent.
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  customer_id uuid references public.customers (id) on delete set null,
  stop_id bigint references public.stops (id) on delete set null,
  kind text not null,
  channel text not null default 'sms' check (channel in ('sms', 'email')),
  to_addr text not null,
  body text not null,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'delivered', 'skipped', 'failed', 'received')),
  sent_by uuid references public.staff (id) on delete set null,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  provider_id text,        -- what Twilio calls the message
  error text,              -- why a text failed, in plain words
  delivered_at timestamptz -- when the phone got it
);
create index if not exists messages_status_idx on public.messages (status, created_at);
create index if not exists messages_provider_idx on public.messages (provider_id);
create index if not exists messages_customer_idx on public.messages (customer_id, created_at desc);
alter table public.messages enable row level security;

-- Waitlist, sign up requests and commercial quote requests in one list.
create table if not exists public.leads (
  id bigint generated always as identity primary key,
  kind text not null default 'waitlist' check (kind in ('waitlist', 'signup_request', 'commercial', 'phone')),
  name text,
  email text,
  phone text,
  address text,
  zip text,
  details text,
  status text not null default 'new' check (status in ('new', 'contacted', 'quoted', 'won', 'lost')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_status_idx on public.leads (status, created_at desc);
alter table public.leads enable row level security;

-- Copy the waitlist into leads once, so the office sees everyone who already joined.
insert into public.leads (kind, name, email, phone, address, zip, details, created_at)
select 'waitlist', w.name, w.email, w.phone, w.address, w.zip, case when w.texts_ok then 'Text when we start there' else null end, w.created_at
from public.waitlist w
where not exists (select 1 from public.leads l where l.kind = 'waitlist' and l.created_at = w.created_at and coalesce(l.phone, '') = coalesce(w.phone, ''));

-- Private bucket for gate photos. Customers see a photo only through a link that expires.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gate-photos', 'gate-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Live map on the truck link: cached road route and traffic arrival time per stop, and the scooper's location consent.
alter table public.stops add column if not exists eta_at timestamptz;
alter table public.stops add column if not exists route_polyline text;
alter table public.stops add column if not exists route_at timestamptz;
alter table public.stops add column if not exists route_meters int;
alter table public.staff add column if not exists location_ok_at timestamptz;

-- Who runs a route (Nov 18, 2026). A scooper always does. An owner or office person does when this is on,
-- so an owner who also scoops gets the yards. The week plan and new sign ups only give yards to these people.
alter table public.staff add column if not exists scoops boolean not null default false;
update public.staff set scoops = true where role = 'scooper' and not scoops;

-- The first time a lead left New (Nov 18, 2026). The Leads screen shows how fast the office reached them.
alter table public.leads add column if not exists contacted_at timestamptz;

-- Crash log. Server errors and crashes in the crew app or on a truck link. The office reads it on the Health tab.
create table if not exists public.errors (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  source text not null,
  path text,
  message text not null,
  detail text
);
create index if not exists errors_at_idx on public.errors (at desc);
alter table public.errors enable row level security;

-- Office settings saved from the Schedule tab: yards one scooper does in a day, and the days we scoop.
create table if not exists public.settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;

-- Sign in lock. One row for every "email me a code" request and every code try on a staff email.
-- The server counts them: 5 code tries in 15 minutes, then that email waits. Rows older than two days are cleared
-- by the nightly job. Only the server reads or writes this table.
create table if not exists public.auth_tries (
  id bigint generated always as identity primary key,
  email text not null,
  kind text not null check (kind in ('send', 'try')),
  at timestamptz not null default now()
);
create index if not exists auth_tries_email_at on public.auth_tries (email, kind, at desc);
alter table public.auth_tries enable row level security;

-- Second lock on every table. Row level security already keeps the public keys out: no table has a public policy,
-- and customers can only read their own row. This takes away the table rights too, so a table that is ever left
-- without row level security by mistake is still closed. The website and the apps never read a table from the
-- browser. Everything goes through the server, which uses the service key and is not touched by this.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon;
    revoke all on all sequences in schema public from anon;
    alter default privileges in schema public revoke all on tables from anon;
    alter default privileges in schema public revoke all on sequences from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on all tables in schema public from authenticated;
    revoke all on all sequences in schema public from authenticated;
    alter default privileges in schema public revoke all on tables from authenticated;
    alter default privileges in schema public revoke all on sequences from authenticated;
    grant select on public.customers to authenticated; -- the "customers read own row" policy still decides which row
  end if;
end $$;


-- When a customer replied STOP to a text. START only turns texts back on for someone who had stopped.
alter table public.customers add column if not exists texts_stopped_at timestamptz;

-- The schedule is a day AND a time (Joe, November 21, 2026). The office sets both in the Field App, and that is what
-- tells the customer. service_time is the time on the service day ("10:30"), service_time2 the time on the second day
-- of a twice a week plan (empty means the same time). visit_time is a change for that one visit.
alter table public.customers add column if not exists service_time text check (service_time is null or service_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table public.customers add column if not exists service_time2 text check (service_time2 is null or service_time2 ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table public.stops add column if not exists visit_time text check (visit_time is null or visit_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
-- Slot or exact time (Joe, November 29, 2026, supabase/patch-2026-11-29.sql). A time is a slot unless it is marked here.
alter table public.customers add column if not exists time_exact boolean not null default false;
alter table public.customers add column if not exists time_exact2 boolean not null default false;
alter table public.stops add column if not exists visit_exact boolean not null default false;

-- One time cleanups that save a card (Joe, Dec 21, 2026: "I think you book it and save a card").
-- One row for each one time cleanup. How it moves from booked to paid is written in src/worker/worker.js
-- ("a one time cleanup that saves a card").
create table if not exists public.once_jobs (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.customers (id) on delete cascade,
  lead_id bigint references public.leads (id) on delete set null,
  stop_id bigint references public.stops (id) on delete set null,
  session text unique,            -- the Stripe card form it was booked with: one form is one booking
  dogs smallint not null default 1 check (dogs between 1 and 20),
  status text not null default 'booked' check (status in ('booked', 'set', 'held', 'failed', 'paid', 'owed', 'canceled')),
  day date,
  visit_time text check (visit_time is null or visit_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  hours numeric(4,2),             -- how long the office thinks it takes. The hold is this many hours
  hold_id text,                   -- the Stripe payment that holds the price
  hold_cents int,
  held_at timestamptz,
  hold_until timestamptz,         -- when the bank lets the hold go
  hold_tries int not null default 0,
  hold_error text,                -- why the card said no, in plain words
  worked numeric(4,2),            -- how long it took
  total_cents int,
  paid_cents int not null default 0,
  paid_at timestamptz,
  invoice_id text,                -- the Stripe bill for what the hold did not cover
  told_on date,                   -- the last day the office was told to charge it
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists once_jobs_day_idx on public.once_jobs (status, day);
create index if not exists once_jobs_customer_idx on public.once_jobs (customer_id);
create index if not exists once_jobs_lead_idx on public.once_jobs (lead_id);
create index if not exists once_jobs_stop_idx on public.once_jobs (stop_id);
-- Only the website server (secret key) reads and writes it.
alter table public.once_jobs enable row level security;

-- Cash to collect (Joe, Dec 28, 2026: "remind us for cash payment, end of the month please"). One row for each customer
-- who pays cash and each month, made in the last 7 days of the month. The rules are in src/worker/worker.js ("cash to collect").
create table if not exists public.cash_due (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.customers (id) on delete cascade,
  month date not null,            -- the first day of the month the cash is for
  cents int not null check (cents > 0), -- the price of their plan when the row was made
  status text not null default 'due' check (status in ('due', 'paid', 'off')), -- off: the office said nothing is owed
  marked_at timestamptz,          -- when someone tapped it
  staff_id uuid references public.staff (id) on delete set null, -- who tapped it
  created_at timestamptz not null default now(),
  unique (customer_id, month)
);
create index if not exists cash_due_status_idx on public.cash_due (status, marked_at);
-- Only the website server (secret key) reads and writes it.
alter table public.cash_due enable row level security;
