-- City days for new sign ups (Joe via Atlas, Dec 2, 2026).
-- Goodyear Monday, Buckeye Tuesday, Litchfield Park and Citrus Park / Waddell Wednesday.
-- Mapped by route area (the six ZIPs in current data): 85338/85395 goodyear, 85326/85396 buckeye,
-- 85340 litchfield, 85355 citrus. This only fills area_days. It does not touch customers.
insert into public.area_days (area, day, updated_at) values
  ('goodyear', 1, now()),
  ('buckeye', 2, now()),
  ('litchfield', 3, now()),
  ('citrus', 3, now())
on conflict (area) do update set day = excluded.day, updated_at = excluded.updated_at;
