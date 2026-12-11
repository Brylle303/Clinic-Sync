// ClinicSync – TC-15 / NFR-01 load test (k6)
// Requirement: 50 simultaneous queries, each responding in under 200 ms.
//
// Run (PowerShell):
//   $env:SUPABASE_URL="https://YOUR-PROJECT.supabase.co"
//   $env:SUPABASE_KEY="sb_publishable_..."
//   k6 run load-test.js
//
// Run (Mac/Linux):
//   SUPABASE_URL=https://YOUR-PROJECT.supabase.co SUPABASE_KEY=sb_publishable_... k6 run load-test.js

import http from 'k6/http';
import { check } from 'k6';

const URL = __ENV.SUPABASE_URL;
const KEY = __ENV.SUPABASE_KEY;
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` };

export const options = {
  scenarios: {
    // 1) Exactly what NFR-01 says: 50 users fire one query each, at the same moment.
    burst_50_simultaneous: {
      executor: 'per-vu-iterations',
      vus: 50,
      iterations: 1,
      exec: 'readQueries',
      tags: { test: 'burst' },
    },
    // 2) Sustained: 50 users keep querying for 30 seconds (more realistic clinic load).
    sustained_50_users: {
      executor: 'constant-vus',
      vus: 50,
      duration: '30s',
      startTime: '5s', // starts after the burst finishes
      exec: 'readQueries',
      tags: { test: 'sustained' },
    },
  },
  thresholds: {
    // Pass/fail rules printed at the end (✓ or ✗)
    'http_req_duration{test:burst}': ['max<200'],      // "each under 200 ms"
    'http_req_duration{test:sustained}': ['p(95)<200'], // 95% of requests under 200 ms
    http_req_failed: ['rate<0.01'],                     // under 1% errors
  },
};

// The same read queries the app runs after login
export function readQueries() {
  const r1 = http.get(`${URL}/rest/v1/bookings?select=*&order=date.asc`, { headers, tags: { query: 'bookings' } });
  const r2 = http.get(`${URL}/rest/v1/doctors?select=*`, { headers, tags: { query: 'doctors' } });
  check(r1, { 'bookings: status 200': (r) => r.status === 200 });
  check(r2, { 'doctors: status 200': (r) => r.status === 200 });
}
