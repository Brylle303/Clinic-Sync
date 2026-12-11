-- D-02 + D-03: sign-in through Supabase Auth (hashed passwords) and Row Level Security.
--
-- READ docs/SECURITY-MIGRATION.md FIRST. This is a coordinated cut-over: the front-end
-- that matches this file signs in with Supabase Auth and will not work against the old
-- plain-text login, and the old front-end stops working once this file is applied.
--
-- Order:  001 -> 002 -> THIS FILE -> scripts/migrate-users-to-auth.mjs -> deploy front-end
--         -> verify -> 004_drop_plaintext_passwords.sql
-- Safe to re-run.

begin;

-- ---------------------------------------------------------------------------
-- 1. Profile rows (public.users) get linked to Supabase Auth accounts
-- ---------------------------------------------------------------------------
alter table public.users
  add column if not exists auth_id uuid references auth.users (id) on delete cascade;

create unique index if not exists users_auth_id_key on public.users (auth_id);
-- Usernames are unique ignoring case, because they become the local part of the sign-in email.
-- If this fails, two accounts share a username (ignoring case): rename one, then re-run.
create unique index if not exists users_username_lower_key on public.users (lower(username));

-- Nothing writes the password column any more; allow it to be empty until 004 drops it.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'users' and column_name = 'password') then
    alter table public.users alter column password drop not null;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Helpers used by the policies. SECURITY DEFINER so they can read public.users
--    even though the caller cannot; they only ever answer about the caller.
-- ---------------------------------------------------------------------------
create or replace function public.app_role()
returns text
language sql stable security definer set search_path = public
as $$ select u.role from public.users u where u.auth_id = auth.uid() $$;

create or replace function public.app_username()
returns text
language sql stable security definer set search_path = public
as $$ select u.username from public.users u where u.auth_id = auth.uid() $$;

-- Ids of the doctor record(s) linked to the caller. The app links a doctor account to a
-- doctors row by doctors.user_id = users.id or doctors.username = users.username; use
-- whichever of those columns exists in this database.
create or replace function public.my_doctor_ids()
returns setof public.doctors.id%type
language plpgsql stable security definer set search_path = public
as $$
declare
  conds text[] := array[]::text[];
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'doctors' and column_name = 'user_id') then
    conds := array_append(conds, 'd.user_id::text = u.id::text');
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'doctors' and column_name = 'username') then
    conds := array_append(conds, 'd.username = u.username');
  end if;
  if array_length(conds, 1) is null then
    return;  -- no link column: this account has no doctor record
  end if;
  return query execute
    'select d.id from public.doctors d join public.users u on u.auth_id = auth.uid() where '
    || array_to_string(conds, ' or ');
end;
$$;

revoke all on function public.app_role(), public.app_username(), public.my_doctor_ids() from public, anon;
grant execute on function public.app_role(), public.app_username(), public.my_doctor_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Every new Auth account gets a profile row. The role is ALWAYS 'patient' here, so
--    nobody can register as staff or doctor from the browser (D-04, enforced server-side).
--    If a profile with that username already exists (an account being migrated), the
--    trigger does nothing; scripts/migrate-users-to-auth.mjs links it explicitly.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  email_name text := split_part(new.email, '@', 1);
  chosen text := new.raw_user_meta_data ->> 'username';
begin
  -- Trust the username the client sent only if it matches the email it signed up with.
  if chosen is null or lower(chosen) <> lower(email_name) then
    chosen := email_name;
  end if;
  insert into public.users (username, role, auth_id)
  values (chosen, 'patient', new.id)
  on conflict ((lower(username))) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- 4. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.users    enable row level security;
alter table public.doctors  enable row level security;
alter table public.bookings enable row level security;
alter table public.patients enable row level security;

-- Signed-out visitors (the anon key) get no access to any table.
revoke all on public.users, public.doctors, public.bookings, public.patients from anon;
revoke all on public.booking_availability from anon;

-- users: a person can read only their own profile. Nobody can write from the browser
-- (profiles are created by the trigger above, roles are changed in the dashboard).
drop policy if exists users_select_self on public.users;
create policy users_select_self on public.users
  for select to authenticated
  using (auth_id = auth.uid());

-- doctors: every signed-in user can read doctors (patients need names, slots, blocked dates).
-- Only the linked doctor can change their own record.
drop policy if exists doctors_select on public.doctors;
create policy doctors_select on public.doctors
  for select to authenticated
  using (true);

drop policy if exists doctors_update_own on public.doctors;
create policy doctors_update_own on public.doctors
  for update to authenticated
  using (id in (select public.my_doctor_ids()))
  with check (id in (select public.my_doctor_ids()));

-- bookings (D-13):
--   staff   see and manage every booking
--   doctors see and manage the bookings of their own doctor record, and add / remove
--           their own "BLOCKED" slot rows
--   patients see and manage only bookings made under their own username
drop policy if exists bookings_select on public.bookings;
create policy bookings_select on public.bookings
  for select to authenticated
  using (
    (select public.app_role()) = 'staff'
    or ((select public.app_role()) = 'patient' and username = (select public.app_username()))
    or ((select public.app_role()) = 'doctor' and doctor_id in (select public.my_doctor_ids()))
  );

drop policy if exists bookings_insert on public.bookings;
create policy bookings_insert on public.bookings
  for insert to authenticated
  with check (
    ((select public.app_role()) = 'patient'
       and username = (select public.app_username())
       and patient is distinct from 'BLOCKED')
    or ((select public.app_role()) = 'doctor'
       and patient = 'BLOCKED'
       and doctor_id in (select public.my_doctor_ids()))
  );

drop policy if exists bookings_update on public.bookings;
create policy bookings_update on public.bookings
  for update to authenticated
  using (
    (select public.app_role()) = 'staff'
    or ((select public.app_role()) = 'patient'
        and username = (select public.app_username())
        and patient is distinct from 'BLOCKED')
    or ((select public.app_role()) = 'doctor' and doctor_id in (select public.my_doctor_ids()))
  )
  with check (
    (select public.app_role()) = 'staff'
    or ((select public.app_role()) = 'patient'
        and username = (select public.app_username())
        and patient is distinct from 'BLOCKED')
    or ((select public.app_role()) = 'doctor' and doctor_id in (select public.my_doctor_ids()))
  );

-- Only a doctor removing their own "BLOCKED" slot may delete a row (cancelling a real
-- booking is an update that sets status = 'cancelled', never a delete).
drop policy if exists bookings_delete on public.bookings;
create policy bookings_delete on public.bookings
  for delete to authenticated
  using (
    (select public.app_role()) = 'doctor'
    and patient = 'BLOCKED'
    and doctor_id in (select public.my_doctor_ids())
  );

-- patients (clinic records): staff only.
drop policy if exists patients_staff_select on public.patients;
create policy patients_staff_select on public.patients
  for select to authenticated
  using ((select public.app_role()) = 'staff');

drop policy if exists patients_staff_update on public.patients;
create policy patients_staff_update on public.patients
  for update to authenticated
  using ((select public.app_role()) = 'staff')
  with check ((select public.app_role()) = 'staff');

commit;
