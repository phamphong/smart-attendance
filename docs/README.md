# Smart Attendance — Documentation

Documentation for the Smart Attendance product, covering both the **Admin web portal** and the **Employee mobile app**. Each screen has its own page with a screenshot, functional description, data sources, and links to the underlying code.

> 🇻🇳 Bản tiếng Việt: [README.vi.md](./README.vi.md)

## Contents

### Admin portal (`apps/admin`, React + rsbuild + shadcn/ui)

Desktop-first web UI used by admins and managers.

| Screen | Docs |
|--------|------|
| Login | [en/login.md](./admin/en/login.md) |
| Dashboard | [en/dashboard.md](./admin/en/dashboard.md) |
| Branches | [en/branches.md](./admin/en/branches.md) |
| Employees | [en/employees.md](./admin/en/employees.md) |
| Attendance | [en/attendance.md](./admin/en/attendance.md) |
| Leave | [en/leave.md](./admin/en/leave.md) |
| Special Days | [en/special-days.md](./admin/en/special-days.md) |
| Leaderboard | [en/leaderboard.md](./admin/en/leaderboard.md) |
| Reports | [en/reports.md](./admin/en/reports.md) |
| Settings | [en/settings.md](./admin/en/settings.md) |

### Mobile app (`apps/mobile`, React Native + Expo Router + NativeWind)

Phone-first app used by employees day-to-day. Screenshots below are captured from the Expo web build at iPhone 14 (390 × 844) viewport.

| Screen | Docs |
|--------|------|
| Login | [en/login.md](./mobile/en/login.md) |
| Home (Check-in/out) | [en/home.md](./mobile/en/home.md) |
| History | [en/history.md](./mobile/en/history.md) |
| Leave | [en/leave.md](./mobile/en/leave.md) |
| Leaderboard | [en/leaderboard.md](./mobile/en/leaderboard.md) |
| Profile | [en/profile.md](./mobile/en/profile.md) |
| Notifications | [en/notifications.md](./mobile/en/notifications.md) |
| Manual Attendance | [en/manual-attendance.md](./mobile/en/manual-attendance.md) |
| Request Leave | [en/request-leave.md](./mobile/en/request-leave.md) |

## How to reproduce the screenshots

1. Start infrastructure: `docker-compose up -d` (postgres + redis).
2. Migrate and seed: `pnpm db:migrate && pnpm db:seed`.
3. Start all apps: `pnpm dev` (API on :3000, admin on :5173, mobile on :8081).
4. Admin — open `http://localhost:5173` and sign in as `admin@company.com / Password123!`.
5. Mobile — open `http://localhost:8081` on an iPhone-sized viewport (or Expo Go) and sign in as `employee1@company.com / Password123!`.

Screenshots live under [`docs/screenshots/`](./screenshots/).

## Default seed accounts

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@company.com` | `Password123!` |
| Manager | `manager1@company.com` … `manager5@company.com` | `Password123!` |
| Employee | `employee1@company.com` … `employee50@company.com` | `Password123!` |

## Related reading

- Top-level project overview and commands: [CLAUDE.md](../CLAUDE.md)
- Shared Zod schemas / types: [`packages/shared`](../packages/shared)
- Drizzle schema and seed: [`packages/db`](../packages/db)
