-- D-10: indexes for the queries the app and the k6 load test actually run.
-- Safe to run more than once. Run in the Supabase SQL editor.

-- Doctor schedule grid / availability checks: filter by doctor and date.
create index if not exists bookings_doctor_date_idx on public.bookings (doctor_id, date);

-- Patient dashboard: "my bookings" filters by username.
create index if not exists bookings_username_idx on public.bookings (username);

-- Login / registration look users up by username.
create index if not exists users_username_idx on public.users (username);

analyze public.bookings;
analyze public.users;
