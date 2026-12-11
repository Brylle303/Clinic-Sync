# ClinicSync

Web-based online appointment booking system for small clinics. A project in compliance of the requirements in CPE 3121 (Software Development Strategies).

## Overview

ClinicSync is a single-page React application backed by Supabase. It lets patients find doctors and book, reschedule, or cancel appointments, while clinic staff manage patient records and doctors manage their availability. Access is role-based: patient, staff, and doctor.

## Features

### Public

- Landing page
- Sign in and registration (patient, clinic staff, doctor)

### Patient

- Search doctors by name or specialty
- Browse 14-day availability per doctor
- Book available time slots
- View appointments
- Reschedule or cancel appointments

### Staff

- Dashboard of clinic appointments
- Search patient records
- Edit patient details (name, age, contact number, medical notes)

### Doctor

- Dashboard of appointments
- Schedule manager with weekly and monthly calendar views
- Block or unblock days and individual time slots in the weekly schedule grid
- Reschedule or cancel bookings
- Shift manager to add or remove standard time slots

## Tech Stack

| Layer               | Technology                    |
| ------------------- | ----------------------------- |
| Frontend            | React 19 (JSX)                |
| Build tool          | Vite 8                        |
| Routing             | React Router DOM 7            |
| Backend / database  | Supabase (PostgreSQL)         |
| Styling             | Plain CSS                     |
| Linting             | ESLint 10                     |

## Getting Started

### Prerequisites

- Node.js 20.19+ or 22.12+ (Node.js 24 LTS recommended)
- npm

### Installation

```bash
git clone <repository-url>
cd clinicsync-new
npm install
```

Create a `.env.local` file in the project root and add your Supabase credentials:

```env
VITE_SUPABASE_URL=your-project-url
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Start the development server:

```bash
npm run dev
```

### Available Scripts

| Command           | Description                            |
| ----------------- | -------------------------------------- |
| `npm run dev`     | Start the Vite development server      |
| `npm run build`   | Build the production bundle to `dist/` |
| `npm run preview` | Preview the production build locally   |
| `npm run lint`    | Run ESLint across the project          |

## Environment Variables

| Variable                    | Description                                                                 |
| --------------------------- | --------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`         | Supabase project URL                                                        |
| `VITE_SUPABASE_ANON_KEY`    | Supabase anonymous (public) API key                                         |
| `VITE_AUTH_EMAIL_DOMAIN`    | Optional. Placeholder email domain for usernames (default `clinicsync.invalid`) |

These are read in `src/supabase.js`. Store credentials in `.env.local`, which is gitignored. Do not commit real credentials.

## Project Structure

```text
clinicsync-new/
├── public/
│   ├── _redirects          # SPA fallback for Netlify
│   ├── favicon.svg
│   ├── icons.svg
│   └── main-logo.png
├── docs/
│   └── SECURITY-MIGRATION.md   # D-02 / D-03 / D-13 cut-over steps
├── scripts/
│   └── migrate-users-to-auth.mjs   # one-time move of accounts into Supabase Auth
├── supabase/migrations/    # SQL to run in the Supabase SQL editor, in order
├── src/
│   ├── assets/             # Logos, icons, hero images
│   ├── pages/
│   │   ├── LandingPage.jsx / .css
│   │   ├── LoginPage.jsx / .css
│   │   ├── Dashboard.jsx / .css
│   │   ├── BookAppointment.jsx / .css
│   │   ├── PatientRecords.jsx / .css
│   │   ├── DoctorSchedules.jsx / .css
│   │   └── ReschedulePage.jsx / .css
│   ├── App.css             # Unused template styles
│   ├── auth.js             # Username-to-email mapping for Supabase Auth
│   ├── ClinicSync.jsx      # App shell, auth state, and routes
│   ├── ClinicSync.css      # App shell layout and navigation
│   ├── constants.js        # TODAY date helper and design tokens
│   ├── index.css           # Unused template styles
│   ├── styles.js           # Legacy shared style tokens (unused)
│   ├── supabase.js         # Supabase client
│   └── main.jsx            # App entry point
├── index.html
├── vite.config.js
└── package.json
```

## Routes & Access

| Route         | Access                                               | Purpose                                        |
| ------------- | ---------------------------------------------------- | ---------------------------------------------- |
| `/`           | Public (redirects to `/dashboard` when signed in)    | Landing page                                   |
| `/login`      | Public                                               | Sign in / register                             |
| `/dashboard`  | All roles                                            | Appointments dashboard                         |
| `/book`       | Patient, Doctor                                      | Doctor search and booking / schedule manager   |
| `/records`    | Staff                                                | Patient records                                |
| `/schedule`   | Doctor                                               | Shift manager                                  |
| `/reschedule` | Signed-in users with a selected booking              | Reschedule an appointment                      |

## Supabase Schema

| Table      | Columns                                         |
| ---------- | ----------------------------------------------- |
| `users`    | `id`, `username`, `role`, `auth_id` (links to Supabase Auth) |
| `doctors`  | `id`, `name`, `specialty`, `slots`, `blocked_dates` |
| `bookings` | `id`, `doctor_id`, `date`, `slot`, `patient`, `username` |
| `patients` | `id`, `name`, `age`, `contact`, `notes`         |

Notes:

- `doctors.slots` and `doctors.blocked_dates` are arrays.
- Passwords are held by Supabase Auth (hashed), not in `users`. Row Level Security limits each role to its own rows; see `docs/SECURITY-MIGRATION.md`.
- Patients read slot availability from the `booking_availability` view (doctor, date, slot only).
- A blocked time slot is stored as a booking with `patient = "BLOCKED"`.
- `doctors` rows may also include `username` or `user_id` to link a doctor account to their schedule.

## Deployment

ClinicSync builds to static files with Vite and can be hosted on any static host (Netlify, Vercel, GitHub Pages, and similar).

1. Run `npm run build`; the output is written to `dist/`.
2. `public/_redirects` provides the SPA fallback (`/* /index.html 200`) for Netlify.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the hosting provider's environment settings.

## Team

Team 5:

| Name      | Role                     |
| --------- | ------------------------ |
| Castro    | Project Lead             |
| Cortes    | Lead Developer           |
| Lagumbay  | QA (Quality Assurance)   |
