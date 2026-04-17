# Smart Attendance — Tài liệu

Tài liệu của sản phẩm Smart Attendance, bao gồm **Cổng quản trị Admin (web)** và **Ứng dụng Mobile cho nhân viên**. Mỗi màn hình có một file riêng gồm screenshot, mô tả chức năng, nguồn dữ liệu và link tới code.

> 🇬🇧 English version: [README.md](./README.md)

## Mục lục

### Cổng admin (`apps/admin`, React + rsbuild + shadcn/ui)

Web UI tối ưu desktop, dùng bởi admin và manager.

| Màn hình | Tài liệu |
|----------|----------|
| Đăng nhập | [vi/login.md](./admin/vi/login.md) |
| Dashboard | [vi/dashboard.md](./admin/vi/dashboard.md) |
| Chi nhánh | [vi/branches.md](./admin/vi/branches.md) |
| Nhân viên | [vi/employees.md](./admin/vi/employees.md) |
| Chấm công | [vi/attendance.md](./admin/vi/attendance.md) |
| Nghỉ phép | [vi/leave.md](./admin/vi/leave.md) |
| Ngày đặc biệt | [vi/special-days.md](./admin/vi/special-days.md) |
| Bảng xếp hạng | [vi/leaderboard.md](./admin/vi/leaderboard.md) |
| Báo cáo | [vi/reports.md](./admin/vi/reports.md) |
| Cài đặt | [vi/settings.md](./admin/vi/settings.md) |

### App Mobile (`apps/mobile`, React Native + Expo Router + NativeWind)

App dùng hàng ngày bởi nhân viên. Screenshot chụp từ Expo web ở viewport iPhone 14 (390 × 844).

| Màn hình | Tài liệu |
|----------|----------|
| Đăng nhập | [vi/login.md](./mobile/vi/login.md) |
| Trang chủ (Chấm công) | [vi/home.md](./mobile/vi/home.md) |
| Lịch sử | [vi/history.md](./mobile/vi/history.md) |
| Nghỉ phép | [vi/leave.md](./mobile/vi/leave.md) |
| Bảng xếp hạng | [vi/leaderboard.md](./mobile/vi/leaderboard.md) |
| Hồ sơ | [vi/profile.md](./mobile/vi/profile.md) |
| Thông báo | [vi/notifications.md](./mobile/vi/notifications.md) |
| Chấm công bù | [vi/manual-attendance.md](./mobile/vi/manual-attendance.md) |
| Tạo yêu cầu nghỉ | [vi/request-leave.md](./mobile/vi/request-leave.md) |

## Cách tái tạo screenshot

1. Chạy hạ tầng: `docker-compose up -d` (postgres + redis).
2. Migrate + seed: `pnpm db:migrate && pnpm db:seed`.
3. Chạy toàn bộ app: `pnpm dev` (API :3000, admin :5173, mobile :8081).
4. Admin — mở `http://localhost:5173`, đăng nhập `admin@company.com / Password123!`.
5. Mobile — mở `http://localhost:8081` với viewport cỡ iPhone (hoặc Expo Go), đăng nhập `employee1@company.com / Password123!`.

Screenshot nằm trong [`docs/screenshots/`](./screenshots/).

## Tài khoản seed mặc định

| Vai trò | Email | Mật khẩu |
|---------|-------|----------|
| Admin | `admin@company.com` | `Password123!` |
| Manager | `manager1@company.com` … `manager5@company.com` | `Password123!` |
| Employee | `employee1@company.com` … `employee50@company.com` | `Password123!` |

## Đọc thêm

- Tổng quan dự án + command: [CLAUDE.md](../CLAUDE.md)
- Zod schema / types dùng chung: [`packages/shared`](../packages/shared)
- Drizzle schema + seed: [`packages/db`](../packages/db)
