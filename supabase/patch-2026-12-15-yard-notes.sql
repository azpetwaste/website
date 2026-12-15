-- Arizona Pet Waste: who changed the yard notes last, and when. December 15, 2026.
-- Safe to run more than once. It only adds two empty columns: nothing the live site uses today is changed or removed.
-- Joe, Dec 14, 2026: "can we make sure we have an area where the tech can have a note for every customer internally,
-- just for every yard?", and on the name and the time: "sure do the optional too".
-- The yard notes are customers.office_notes (the office card and the crew's yard screen). office_notes_at is when they
-- were last changed and office_notes_by is the team member who changed them. Before this is run the notes still save
-- and show, with no name on them.
--
-- How to run it: Supabase dashboard, project arizonapetwaste, SQL Editor, New query. Paste this file. Run.
-- It answers "Success. No rows returned".
alter table public.customers add column if not exists office_notes_at timestamptz;
alter table public.customers add column if not exists office_notes_by uuid references public.staff (id) on delete set null;
