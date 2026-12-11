-- D-13: let patients see WHICH slots are taken without seeing WHO took them.
-- The app no longer downloads other patients' bookings; it reads this view instead.
-- The view exposes only doctor, date and slot of bookings that are not cancelled
-- (admin "BLOCKED" rows are included so blocked slots show as unavailable).
-- Run this BEFORE deploying the matching front-end.

create or replace view public.booking_availability as
  select b.doctor_id, b.date, b.slot
  from public.bookings b
  where b.status is distinct from 'cancelled';

-- The view runs with its owner's rights on purpose, so it keeps working once Row Level
-- Security (003) hides the underlying rows from patients.
grant select on public.booking_availability to anon, authenticated;
