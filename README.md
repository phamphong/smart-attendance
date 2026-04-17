# Smart Attendance — Chấm công thông minh

Hệ thống chấm công thông minh cho doanh nghiệp quy mô 100 chi nhánh, 5.000 nhân viên.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Mobile App | React Native (Expo) |
| Admin Portal | ReactJS (rsbuild) + shadcn/ui |
| Backend API | NestJS + Fastify adapter |
| Authentication | better-auth |
| Database | PostgreSQL + Drizzle ORM |
| Cache/Queue | Redis 7.2 + BullMQ |
| Monorepo | Turborepo + pnpm |

## Quick Start

### Prerequisites
- Docker + Docker Compose
- Node.js 20+
- pnpm 9+

### 1-Click Deploy
```bash
docker-compose up
```

This starts:
- PostgreSQL (port 5432)
- Redis (port 6379)
- API server (port 3000)
- Admin portal (port 5173)

### Development

```bash
# Install dependencies
pnpm install

# Start database
docker-compose up -d postgres redis

# Run migrations
pnpm db:migrate

# Seed data
pnpm db:seed

# Start all apps in dev mode
pnpm dev
```

### Default Accounts (after seed)

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@company.com | admin123456 |
| Manager | manager1@company.com | manager123 |
| Employee | employee1@company.com | employee123 |

## Documentation

Tài liệu song ngữ từng màn hình (admin + mobile), kèm screenshot thực tế và link tới code:

- 🇬🇧 **English:** [docs/README.md](docs/README.md)
- 🇻🇳 **Tiếng Việt:** [docs/README.vi.md](docs/README.vi.md)

| Nhóm | EN | VI |
|------|----|----|
| Admin portal (10 màn) | [docs/admin/en/](docs/admin/en/) | [docs/admin/vi/](docs/admin/vi/) |
| Mobile app (9 màn)    | [docs/mobile/en/](docs/mobile/en/) | [docs/mobile/vi/](docs/mobile/vi/) |
| Screenshots           | [docs/screenshots/admin/](docs/screenshots/admin/) · [docs/screenshots/mobile/](docs/screenshots/mobile/) | — |

Benchmark + cách dựng lại: [load-test/results.md](load-test/results.md).

## Architecture

```
smart-attendance/
├── apps/
│   ├── api/           # NestJS + Fastify (REST API)
│   ├── admin/         # ReactJS + rsbuild (Admin Portal)
│   └── mobile/        # React Native / Expo (Mobile App)
├── packages/
│   ├── shared/        # Zod schemas, types, enums
│   └── db/            # Drizzle ORM, migrations
└── docker-compose.yml
```

## Features

### Core
- ✅ Check-in/Check-out với WiFi SSID/BSSID và GPS geofencing
- ✅ Auto check-in khi mở app
- ✅ Chống gian lận: device binding (1 device/account), mock location detect, VPN detect
- ✅ Cấu hình giờ làm việc theo từng ngày trong tuần per chi nhánh
- ✅ Chấm công bù (không tính streak)

### Quản lý
- ✅ CRUD chi nhánh + cấu hình WiFi/GPS
- ✅ Quản lý nhân viên + phân quyền (Admin/Manager/Employee)
- ✅ Nghỉ phép: tạo đơn, approve/reject, balance tracking
- ✅ Special Days: ngày lễ, nghỉ chi nhánh, ngày làm đột xuất

### Gamification
- ✅ 2 loại Streak: Đúng giờ (On-time) + Đủ giờ (Full-time)
- ✅ 3 streak modes cho ngày đột xuất: Chill Day 😎 / All Hands ✊ / Bonus Round 🎯
- ✅ Leaderboard nhân viên (per chi nhánh) + Leaderboard chi nhánh (system)
- ✅ Badges: 7/30/90-day milestones

### Dashboard & Báo cáo
- ✅ Dynamic Dashboard với widgets kéo thả
- ✅ Báo cáo: generate xlsx/pdf, schedule tự động, kỳ chốt công linh hoạt
- ✅ Notification: push (Expo), in-app, email, Slack, Telegram

## Benchmark

Burst test luồng `GET /api/auth/get-session` → `POST /api/attendance/check-in` (xem [load-test/results.md](load-test/results.md) cho dữ liệu thô + cách dựng lại).

- **Setup:** single-process prod API (`node dist/main`, NODE_ENV=production), Postgres 16 + Redis 7.2 chạy docker cùng host, 15 user đã bound device, ramp 20 s/plateau.
- **autocannon không expose p95** → dùng `p97.5` làm strict proxy (chặt hơn p95 thật).

| conns | rps  | p50  | p97.5 | p99  | Nhận xét |
|------:|-----:|-----:|------:|-----:|----------|
| 100   | 1175 |  90  |  124  |  169 | thoải mái |
| 250   | 1138 | 220  |  324  |  481 | thoải mái |
| **500** | **1150** | **472** | **860** | **969** | **knee — đạt p95 < 1 s** |
| 750   | 1096 | 728  | 1484  | 1499 | vượt 1 s |
| 5000  |  715 | 4810 |15162  |17253 | quá tải |

**Kết quả:** max sustained ~**1150 req/s** (≈ **575 check-ins/s**) với p95 < 1 s; throughput ceiling ~1180 req/s.

### Đáp ứng 5000 CCU: roadmap

5000 CCU **không đồng nghĩa 5000 req/s**. Mobile app thực tế có cadence ~30 s giữa request/user ⇒ 5000 user × (1 req / 30 s) ≈ **167 req/s** — nằm sâu trong budget 1150 req/s hiện tại. Với giờ peak (mọi người check-in 8:00–9:00), giả định mỗi user bắn ~3 req trong 60 giây khung peak ⇒ 5000 × 3 / 60 ≈ **250 req/s** — vẫn ổn.

Kịch bản khó đáp ứng là **burst thật sự 5000 req đồng thời** (vd. đẩy thông báo broadcast khiến toàn bộ user mở app cùng lúc). Muốn phủ luôn kịch bản này, cần nâng dần:

1. **Node.js cluster / horizontal scale (rẻ, 2–3×)**
   - Hiện chạy 1 event loop. Bật Node `cluster` hoặc chạy N container sau load-balancer → thừa RAM/CPU đã có.
   - Kỳ vọng: **~3–4 × throughput** (~3500–4500 req/s) trên cùng máy 8 core.

2. **Tách DB khỏi host API + tuning Postgres (2–4×)**
   - Hiện Postgres/Redis/API share CPU docker. Move Postgres sang host riêng (hoặc managed RDS) → giảm contention.
   - Tăng `max_connections` + đặt **PgBouncer** (transaction pooling) giữa API và Postgres để Nest không mở quá nhiều connection.
   - Đánh index `attendance_records (user_id, check_in_at)` đã có; thêm index composite cho `branch_wifi_configs (branch_id, ssid)` nếu chưa có, để lookup WiFi rẻ hơn.

3. **Cache hot read trong Redis (giảm DB load trong peak)**
   - `GET /auth/get-session` đang query DB mỗi lần → cache session 30–60 s trong Redis (better-auth hỗ trợ sẵn adapter Redis).
   - `branch + wifi_configs` ít thay đổi → cache 5 phút, invalidate khi admin sửa.
   - Kỳ vọng: giảm 50–70 % DB query trong check-in path.

4. **Tối ưu check-in path (1.5–2×)**
   - Hiện 4 query serial: device → attendance-today → branch+wifi → insert.
   - Gộp device + attendance-today vào 1 query (CTE hoặc `Promise.all` cho device + branch), cache wifi_configs.
   - Cân nhắc dời insert sang **write-behind queue** (BullMQ) cho path "auto check-in" non-critical → response 202 ngay, worker persist async. Đổi lấy được ~2× throughput nhưng mất tính consistency tức thời (chỉ nên dùng cho auto-checkin ngầm, không cho manual).

5. **Rate-limit & graceful degradation**
   - Đặt rate limit per-user (đã có better-auth rate limit — cần config forward client IP header, xem warning log hiện tại).
   - Thêm circuit breaker: khi p95 > threshold, trả 503 + `Retry-After` thay vì để client hammer.

### Mốc mục tiêu

| Giai đoạn | Max RPS ước tính | Đủ cho | Công sức |
|-----------|-----------------:|--------|----------|
| Hiện tại (single node, docker) | ~1150 | 5000 CCU thường, giờ peak bình thường | — |
| + Cluster / 2 replica | ~3500 | 5000 CCU peak burst | 1–2 ngày |
| + DB tách host + PgBouncer + Redis cache session/branch | ~6000–8000 | 20 000 CCU peak, broadcast event | 1 tuần |
| + Optimize check-in path + write-behind auto check-in | ~12 000+ | 50 000 CCU | 2 tuần |

Ưu tiên **bước 1 + 2** trước — chi phí thấp, lợi ích lớn nhất, và đủ cho mốc 5000 CCU ở mọi kịch bản trừ broadcast đồng thời tuyệt đối.

## API Documentation

198 unit tests covering all endpoints. Key modules:
- Auth, Devices, Branches, Attendance, Leave, Special Days
- Gamification (Streak, Leaderboard, Badges)
- Notifications, Reports, Dashboard

## Git Flow

`main` ← `develop` ← `feature/*` | `release/*` | `hotfix/*`

Conventional Commits: feat/fix/docs/chore/refactor
