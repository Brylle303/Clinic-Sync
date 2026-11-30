// k6 load test for NFR-01 / TC-15: 50 concurrent queries, each < 200 ms.
// Run: k6 run -e SUPABASE_URL=... -e SUPABASE_ANON_KEY=... load/supabase-load.js
import http from 'k6/http'
import { check, sleep } from 'k6'

const BASE = __ENV.SUPABASE_URL
const KEY = __ENV.SUPABASE_ANON_KEY

export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<200'],
    http_req_failed: ['rate<0.01'],
  },
}

export default function () {
  const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` }
  const res1 = http.get(`${BASE}/rest/v1/doctors?select=*`, { headers })
  check(res1, { 'doctors 200': (r) => r.status === 200 })
  const res2 = http.get(`${BASE}/rest/v1/bookings?select=*`, { headers })
  check(res2, { 'bookings 200': (r) => r.status === 200 })
  const res3 = http.get(`${BASE}/rest/v1/patients?select=*`, { headers })
  check(res3, { 'patients 200': (r) => r.status === 200 })
  sleep(1)
}
