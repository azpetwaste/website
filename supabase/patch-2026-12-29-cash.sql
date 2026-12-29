-- Arizona Pet Waste: cash to collect. December 29, 2026.
-- Safe to run more than once. It adds one table: nothing the live site uses today is changed or removed.
-- Joe, Dec 28, 2026: "remind us for cash payment, end of the month please", "in the app",
-- "leave a button there so juan can click it".
-- One row for each customer who pays cash and each month. The app makes the row in the last 7 days of the month and
-- it is the reminder: it shows until someone taps "Got the cash". Before this is run the app shows no cash anywhere
-- and everything else works as before.
--
-- How to run it: Supabase dashboard, project arizonapetwaste, SQL Editor, New query. Paste this file. Run.
-- It answers "Success. No rows returned".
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
