-- A text is claimed as "sending" while we wait for Twilio, and only becomes "sent" when Twilio returns a SID.
-- "sent" with no SID (the Nov 29 day text that never reached Twilio) can no longer happen once this is live.
alter table public.messages drop constraint if exists messages_status_check;
alter table public.messages add constraint messages_status_check check (status in ('queued', 'sending', 'sent', 'delivered', 'skipped', 'failed', 'received'));
