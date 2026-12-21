-- One time cleanups that save a card (Joe, Dec 21, 2026: "I think you book it and save a card").
-- Safe to run twice. It adds one table and changes nothing that is already there.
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
