#!/usr/bin/env node
// Burst test: full flow from "get user info" to "auto check-in".
// Measures max sustained RPS where p95 latency stays below 1s.
//
// Target: prod API at http://localhost:3000 (already running).
// Users: HQ / Hà Nội / Đà Nẵng employees (15 total). All bound to
// deviceFingerprint "LOAD_TEST_FP" via SQL.
//
// Run: node load-test/burst.mjs

import autocannon from 'autocannon';
import { setTimeout as sleep } from 'node:timers/promises';
import { execSync } from 'node:child_process';

const API = 'http://localhost:3000';
const PASSWORD = 'Password123!';
const DEVICE_FP = 'LOAD_TEST_FP';
const WIFI = 'My_Phong_5G';

// 15 employees spread across the 3 branches the user configured.
// i=10,20,30,40,50 → branch-hq; i=8,18,28,38,48 → branch-008 (Hà Nội);
// i=9,19,29,39,49 → branch-009 (Đà Nẵng). Branch coords from DB.
const USERS = [];
const BRANCH_MAP = {
  hq:  { branchId: 'branch-hq',  latitude: 10.83926,  longitude: 106.83057 },
  hn:  { branchId: 'branch-008', latitude: 10.824688, longitude: 106.70604 },
  dn:  { branchId: 'branch-009', latitude: 10.804901, longitude: 106.71694 },
};
for (const i of [10, 20, 30, 40, 50]) USERS.push({ email: `employee${i}@company.com`, ...BRANCH_MAP.hq });
for (const i of [8, 18, 28, 38, 48]) USERS.push({ email: `employee${i}@company.com`, ...BRANCH_MAP.hn });
for (const i of [9, 19, 29, 39, 49]) USERS.push({ email: `employee${i}@company.com`, ...BRANCH_MAP.dn });

function clearTodayAttendance() {
  const cid = execSync('docker ps -qf "ancestor=postgres:16-alpine" | head -1').toString().trim();
  execSync(
    `docker exec ${cid} psql -U postgres -d smart_attendance -c "DELETE FROM attendance_records WHERE user_id IN (SELECT id FROM \\"user\\" WHERE role='employee' AND branch_id IN ('branch-hq','branch-008','branch-009')) AND check_in_at >= date_trunc('day', now());" > /dev/null 2>&1`,
  );
}

async function loginAll() {
  const tokens = [];
  for (const u of USERS) {
    const res = await fetch(`${API}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:8081' },
      body: JSON.stringify({ email: u.email, password: PASSWORD }),
    });
    if (!res.ok) throw new Error(`login failed for ${u.email}: ${res.status} ${await res.text()}`);
    const json = await res.json();
    tokens.push({ ...u, token: json.token });
  }
  return tokens;
}

function buildBody(u) {
  return JSON.stringify({
    branchId: u.branchId,
    method: 'wifi',
    wifiSsid: WIFI,
    deviceFingerprint: DEVICE_FP,
    latitude: u.latitude,   // HQ requires both wifi + gps (locationMethod='both')
    longitude: u.longitude,
  });
}

function runPlateau({ connections, duration, tokens }) {
  return new Promise((resolve, reject) => {
    let i = 0;
    const instance = autocannon(
      {
        url: API,
        connections,
        duration,
        pipelining: 1,
        timeout: 30,
        // Per-connection: pick a user round-robin, set its bearer token,
        // walk through [GET session, POST check-in] repeatedly.
        setupClient(client) {
          const u = tokens[i++ % tokens.length];
          client.setHeaders({
            Authorization: `Bearer ${u.token}`,
            'Content-Type': 'application/json',
          });
          client.setRequests([
            { method: 'GET',  path: '/api/auth/get-session' },
            { method: 'POST', path: '/api/attendance/check-in', body: buildBody(u) },
          ]);
        },
      },
      (err, result) => (err ? reject(err) : resolve(result)),
    );
    instance.on('tick', () => {}); // silence default noise
  });
}

function fmt(r) {
  // autocannon exposes p50 / p90 / p97_5 / p99 but NOT p95.
  // Use p97_5 as a strict proxy for p95 (it's the nearest available percentile
  // ≥ 95 that autocannon reports, so p97_5 < 1s ⇒ p95 < 1s).
  return {
    rps:    Math.round(r.requests.average),
    p50:    r.latency.p50,
    p90:    r.latency.p90,
    p97_5:  r.latency.p97_5,
    p99:    r.latency.p99,
    max:    r.latency.max,
    '2xx':  r['2xx'],
    non2xx: r.non2xx,
    errors: r.errors,
    timeouts: r.timeouts,
  };
}

(async () => {
  console.log('→ logging in', USERS.length, 'employees');
  const tokens = await loginAll();
  console.log('✓ got', tokens.length, 'bearer tokens\n');

  // Warm-up so Node's JIT + DB connection pool reach steady state.
  clearTodayAttendance();
  console.log('→ warm-up (30 conns × 10s)');
  const warm = await runPlateau({ connections: 30, duration: 10, tokens });
  console.log('  warm rps=', warm.requests.average.toFixed(0), 'p95=', warm.latency.p95, 'ms\n');

  // Focused ramp around the knee found in the earlier sweep (~500 conn).
  const plateaus = [100, 250, 500, 750, 1000, 1500, 2000, 3000, 5000];
  const results = [];

  for (const c of plateaus) {
    clearTodayAttendance();
    console.log(`→ plateau c=${c} (d=20s)`);
    const r = await runPlateau({ connections: c, duration: 20, tokens });
    const row = { connections: c, ...fmt(r) };
    results.push(row);
    console.log('  ', row, '\n');
    await sleep(2000);
    if (r.latency.p99 > 10000 || r.errors > 0.1 * (r['2xx'] + r.non2xx)) {
      console.log('× server knee well past — stopping ramp');
      break;
    }
  }

  console.log('\n=== SUMMARY ===');
  console.table(results);

  const passing = results.filter((r) => r.p97_5 < 1000);
  if (passing.length > 0) {
    const best = passing.reduce((a, b) => (b.rps > a.rps ? b : a));
    console.log(
      `\n★ Max sustained RPS with p95 < 1s (proxy: p97.5 < 1s): ~${best.rps} req/s at c=${best.connections} (p50=${best.p50}ms p97.5=${best.p97_5}ms p99=${best.p99}ms)`,
    );
  } else {
    console.log('\n× No plateau met p97.5 < 1s.');
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
