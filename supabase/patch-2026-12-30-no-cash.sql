-- Arizona Pet Waste: no cash. December 30, 2026.
-- Joe, Dec 30, 2026: "We're still not accepting cash at the moment, so get rid of that functionality."
-- It drops the table cash_due (added December 28, 2026 for the "Cash to collect" reminder). Nothing else is touched.
-- Run it AFTER the pull request is live: the app before it still reads the table. Safe to run more than once.
-- Look first: select count(*) from public.cash_due; it had no rows on December 30, 2026. If it has rows, ask Joe.
--
-- How to run it: Supabase dashboard, project arizonapetwaste, SQL Editor, New query. Paste this file. Run.
-- It answers "Success. No rows returned".
drop table if exists public.cash_due;
