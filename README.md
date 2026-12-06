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

- Dashboard showing only the appointments for the signed-in doctor
- Schedule manager with weekly and monthly calendar views (own schedule only)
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

| Command                 | Description                                      |
| ----------------------- | ------------------------------------------------ |
| `npm run dev`           | Start the Vite development server                |
| `npm run build`         | Build the production bundle to `dist/`           |
| `npm run preview`       | Preview the production build locally             |
| `npm run lint`          | Run ESLint across the project                    |
| `npm test`              | Run unit/integration tests in watch mode         |
| `npm run test:run`      | Run the unit/integration suite once (CI mode)    |
| `npm run test:coverage` | Run tests and write an HTML coverage report      |
| `npm run test:report`   | Write JUnit XML + styled HTML test report        |
| `npm run test:collect`  | Copy all reports into `reports/` + build dashboard |
| `npm run test:all`      | Run every test suite and rebuild `reports/`      |
| `npm run test:e2e`      | Run Playwright browser tests                     |
| `npm run test:e2e:report` | Open the last Playwright HTML report           |

## Testing

The project has three layers of automated checks:

1. **Unit tests** for pure logic in `src/lib/` (booking rules, date helpers, scheduling).
2. **Component/integration tests** in `src/pages/` and `src/ClinicSync.integration.test.jsx`, using Vitest, React Testing Library, and a smart Supabase mock.
3. **End-to-end smoke tests** in `e2e/`, using Playwright against the running Vite app.

Run everything from the project root:

```bash
npm run test:run      # unit + integration
npm run test:coverage # same, plus coverage
npm run test:e2e      # browser smoke tests
npm run lint          # static analysis
npm run build         # production build sanity check
```

To generate and view every report in one place:

```bash
npm run test:all
start reports/index.html   # Windows
# macOS: open reports/index.html
```

`reports/index.html` is the single entry point. It links to:

- `reports/vitest-report.html` — styled unit/integration results
- `reports/coverage/index.html` — code coverage by file
- `reports/playwright/index.html` — end-to-end browser results
- `reports/vitest-junit.xml` — machine-readable JUnit results
- `reports/vitest-results.txt` — plain-text summary

`npm run test:all` runs coverage, Playwright, and the Vitest report, then copies everything into `reports/`. If the reports already exist and you only want to rebuild the dashboard, run `npm run test:collect`. The `reports/` folder is gitignored.
Coverage output is also printed in the terminal after `npm run test:coverage`.

## Environment Variables

| Variable                 | Description                          |
| ------------------------ | ------------------------------------ |
| `VITE_SUPABASE_URL`      | Supabase project URL                 |
| `VITE_SUPABASE_ANON_KEY` | Supabase anonymous (public) API key  |

These are read in `src/supabase.js`. Store credentials in `.env.local`, which is gitignored. Do not commit real credentials.

## Project Structure

```text
clinicsync-new/
├── public/
│   ├── _redirects          # SPA fallback for Netlify
│   ├── favicon.svg
│   ├── icons.svg
│   └── main-logo.png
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
| `users`    | `id`, `username`, `password`, `role`            |
| `doctors`  | `id`, `name`, `specialty`, `slots`, `blocked_dates` |
| `bookings` | `id`, `doctor_id`, `date`, `slot`, `patient`, `username` |
| `patients` | `id`, `name`, `age`, `contact`, `notes`         |

Notes:

- `doctors.slots` and `doctors.blocked_dates` are arrays.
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
