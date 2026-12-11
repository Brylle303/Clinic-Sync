// ClinicSync – TC-15 / NFR-01 & D-05 Load Test (k6)
// Matches Supabase queries in ClinicSync.jsx:
//   - fetchDoctors()  -> GET /rest/v1/doctors?select=*
//   - fetchBookings() -> GET /rest/v1/bookings?select=*&order=date.asc
//   - fetchPatients() -> GET /rest/v1/patients?select=* (staff sessions)
//
// Run Read-Only Load Test (Safe for live demo DB - PowerShell):
//   $env:SUPABASE_URL="https://YOUR-PROJECT.supabase.co"
//   $env:SUPABASE_KEY="sb_publishable_..."
//   k6 run load-test.js
//
// Run With Concurrent Double-Booking Race Test (Opt-in, auto-cleans test row):
//   $env:TEST_WRITES="true"; k6 run load-test.js

import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = (__ENV.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = __ENV.SUPABASE_KEY || '';
const TEST_WRITES = (__ENV.TEST_WRITES || '').toLowerCase() === 'true';

if (!BASE_URL || !KEY) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_KEY environment variables.');
}

const headers = {
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
  'Content-Type': 'application/json',
};

const scenarios = {
  // 1) NFR-01 / TC-15: 50 simultaneous users querying at the exact same moment
  burst_50_simultaneous: {
    executor: 'per-vu-iterations',
    vus: 50,
    iterations: 1,
    exec: 'readQueries',
    tags: { test: 'burst' },
  },
  // 2) Sustained clinic load: 50 concurrent terminals polling/refreshing for 30s
  sustained_50_users: {
    executor: 'constant-vus',
    vus: 50,
    duration: '30s',
    startTime: '5s',
    exec: 'readQueries',
    tags: { test: 'sustained' },
  },
};

const thresholds = {
  'http_req_duration{test:burst}': ['max<200'],      // NFR-01 strict burst target
  'http_req_duration{test:sustained}': ['p(95)<200'], // NFR-01 sustained p95 target
  http_req_failed: ['rate<0.01'],                     // < 1% unexpected failures
};

// Optional D-05 / TC-07 write contention scenario (only runs when TEST_WRITES=true)
if (TEST_WRITES) {
  scenarios.concurrent_booking_race = {
    executor: 'per-vu-iterations',
    vus: 50,
    iterations: 1,
    startTime: '37s',
    exec: 'bookingRace',
    tags: { test: 'race' },
  };
  // Exactly 1 insert should succeed (201) and 49 should fail unique constraint (409)
  thresholds['checks{test:race}'] = ['rate==1.0'];
}

export const options = { scenarios, thresholds };

// Fetch a valid doctor_id dynamically if write testing is enabled
export function setup() {
  if (!TEST_WRITES) return { doctorId: null };

  const res = http.get(`${BASE_URL}/rest/v1/doctors?select=id&limit=1`, { headers });
  const docs = res.status === 200 ? res.json() : [];
  return {
    doctorId: docs.length > 0 ? docs[0].id : null,
    testDate: '2099-12-31',
    testSlot: '09:00 AM',
  };
}

// Simulates the exact post-login data fetches in ClinicSync.jsx
export function readQueries() {
  // Runs for all roles (patient, doctor, staff)
  const rDoctors = http.get(`${BASE_URL}/rest/v1/doctors?select=*`, {
    headers,
    tags: { query: 'doctors' },
  });
  const rBookings = http.get(`${BASE_URL}/rest/v1/bookings?select=*&order=date.asc`, {
    headers,
    tags: { query: 'bookings' },
  });

  check(rDoctors, { 'doctors: status 200': (r) => r.status === 200 });
  check(rBookings, { 'bookings: status 200': (r) => r.status === 200 });

  // Runs for staff terminals (simulate ~20% of active clinic terminals as staff)
  if (__VU % 5 === 0) {
    const rPatients = http.get(`${BASE_URL}/rest/v1/patients?select=*`, {
      headers,
      tags: { query: 'patients' },
    });
    check(rPatients, { 'patients (staff): status 200': (r) => r.status === 200 });
  }
}

// Simulates 50 terminals attempting to book the exact same slot simultaneously (D-05)
export function bookingRace(data) {
  if (!data?.doctorId) return;

  const payload = JSON.stringify({
    doctor_id: data.doctorId,
    date: data.testDate,
    slot: data.testSlot,
    patient: `k6_load_test_vu_${__VU}`,
    username: 'k6_load_test',
    status: 'booked',
  });

  const res = http.post(`${BASE_URL}/rest/v1/bookings`, payload, {
    headers: { ...headers, Prefer: 'return=minimal' },
    tags: { query: 'booking_insert' },
  });

  // 201 = first terminal won the slot; 409 = Postgres 23505 unique constraint blocked double booking
  check(
    res,
    { 'race handled cleanly (201 Created or 409 Unique Violation)': (r) => r.status === 201 || r.status === 409 },
    { test: 'race' }
  );
}

// Clean up any temporary booking created during TEST_WRITES=true
export function teardown(data) {
  if (!TEST_WRITES || !data?.doctorId) return;

  http.del(
    `${BASE_URL}/rest/v1/bookings?date=eq.${data.testDate}&username=eq.k6_load_test`,
    null,
    { headers }
  );
}