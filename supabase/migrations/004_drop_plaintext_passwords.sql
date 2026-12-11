-- D-02: remove the plain-text passwords for good.
--
-- Run ONLY after scripts/migrate-users-to-auth.mjs has finished with no failures, the new
-- front-end is deployed, and you have signed in as a patient, a doctor and a staff user.
-- This cannot be undone: take a database backup first.
--
-- Check first: every profile must be linked to an Auth account. This must return 0:
--   select count(*) from public.users where auth_id is null;

alter table public.users drop column if exists password;
