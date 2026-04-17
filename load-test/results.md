# Burst Test — 2026-04-17

**Flow per iteration:** `GET /api/auth/get-session` → `POST /api/attendance/check-in`
(counted as 2 requests by autocannon; RPS below is HTTP requests/sec, not full flows/sec).

**Setup**
- API: `NODE_ENV=production`, `node apps/api/dist/main` (single process, Fastify adapter).
- DB: Postgres 16 + Redis 7.2 in local Docker, same host.
- Users: 15 pre-logged-in employees across `branch-hq` / `branch-008` / `branch-009`, all bound to `deviceFingerprint=LOAD_TEST_FP`.
- Payload: `wifiSsid=My_Phong_5G` + branch lat/lng (HQ needs both WiFi+GPS, DN/HN WiFi-only).
- Ramp: 20 s per plateau, 2 s cooldown, fresh `DELETE attendance_records WHERE today` before each plateau.
- Percentile: `p95` is not exposed by autocannon — `p97.5` used as a **strict** proxy (stricter than true p95).

## Results

| conns | rps  | p50 | p90  | p97.5 | p99   | max   | 2xx   | non-2xx (mostly 409) | errors |
|------:|-----:|----:|-----:|------:|------:|------:|------:|---------------------:|-------:|
| 100   | 1175 |  90 |  108 |   124 |   169 |   225 | 11900 | 11603                |   0    |
| 250   | 1138 | 220 |  292 |   324 |   481 |   523 | 11750 | 11000                |   0    |
| 500   | 1150 | 472 |  553 |   860 |   969 |  1386 | 12008 | 11000                |   7    |
| 750   | 1096 | 728 |  840 |  1484 |  1499 |  2117 | 11981 |  9936                |  19    |
| 1000  | 1033 |1137 | 2961 |  3593 |  3923 |  5766 | 11650 |  9000                | 568    |
| 1500  | 1001 |1537 | 2762 |  3490 |  4282 |  8526 | 11854 |  8166                | 196    |
| 2000  |  966 |2025 | 4169 |  5677 |  6860 |  9303 | 11898 |  7418                | 278    |
| 3000  |  856 |3158 | 6223 |  7479 |  8450 | 11956 | 11784 |  5340                | 286    |
| 5000  |  715 |4810 |11088 | 15162 | 17253 | 17661 | 14305 |     0                | 913    |

(Non-2xx = `409 Already checked in`; the 15 users can only succeed once/day, but the code path is identical up to the insert. All failures do full device + branch + WiFi + attendance-today lookups.)

## Answer

- **Max sustained RPS with p95 < 1s: ~1150 req/s** at ~500 concurrent connections (p50=472 ms, p97.5=860 ms, p99=969 ms).
- In **full flows/sec** (session + check-in), that is **~575 check-ins/sec**.
- Throughput ceiling: **~1180 req/s** (≈590 check-ins/sec). Adding connections past ~500 doesn't buy throughput, only queue depth and latency.

## 5000-CCU reality check

- At 5000 concurrent connections the server delivers **715 req/s with p50=4.8 s, p99=17 s** — effectively overloaded, 913 connection errors in 20 s.
- So the single prod node **cannot** serve 5000 CCU if every user is actively firing requests simultaneously.
- However, a mobile app in the wild does **not** sustain 1 req/s/user. If each of 5000 users polls every ~30 s, total offered load is ~167 req/s — well inside the 1150 req/s budget.
- Concrete verdict: **comfortable up to ~1150 req/s** (≈ 5000 users at 1 action every 4–5 s, or the typical 30 s cadence for 30 000+ users).

## Where the ceiling probably comes from

No profiling done, but the likely suspects:
1. Single Node process — no `cluster`, no multi-instance. One event loop doing all work.
2. Check-in path does ~4 serial Drizzle queries (device, attendance-today, branch+wifi, insert) — each ~1–2 ms.
3. Postgres + Redis share the host with the API in docker, competing for CPU.

To push past 1150 rps you'd scale-out the Node process first (cluster or multiple containers behind a LB), then move Postgres to its own host, then look at query batching.
