-- Arizona Pet Waste: time slots and exact times, November 29, 2026.
-- Safe to run more than once. It only adds three yes or no columns. Nothing the live site uses today is changed or removed.
-- Joe: "Make the time slots be nice... 8 to 12, 1 to 4... But also give them the options to set an exact time as well."
-- A time is a slot (Morning or Afternoon) unless it is marked exact here. An exact time is told to the customer with
-- half an hour of leeway each side. Before this is run every time is a slot and the exact choice does not show.
alter table public.customers add column if not exists time_exact boolean not null default false;
alter table public.customers add column if not exists time_exact2 boolean not null default false;
alter table public.stops add column if not exists visit_exact boolean not null default false;
