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

## Scale Strategy

- **Database:** Indexes tối ưu, cursor-based pagination, JSONB cho flexible config
- **API:** NestJS + Fastify cho throughput cao, Redis session store
- **Queue:** BullMQ cho background jobs (reports, notifications)
- **Peak 5000 CCU:** Connection pooling, Redis cache cho leaderboard/dashboard

## API Documentation

198 unit tests covering all endpoints. Key modules:
- Auth, Devices, Branches, Attendance, Leave, Special Days
- Gamification (Streak, Leaderboard, Badges)
- Notifications, Reports, Dashboard

## Git Flow

`main` ← `develop` ← `feature/*` | `release/*` | `hotfix/*`

Conventional Commits: feat/fix/docs/chore/refactor
