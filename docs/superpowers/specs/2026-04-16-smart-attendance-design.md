# Smart Attendance — Design Spec

## 1. Overview

Hệ thống chấm công thông minh cho doanh nghiệp quy mô 100 chi nhánh, 5.000 nhân viên. Xác định vị trí bằng WiFi SSID/BSSID và/hoặc GPS geofencing. Hỗ trợ auto check-in khi mở app, chống gian lận, gamification, và báo cáo linh hoạt.

**Target:** Single tenant — 1 doanh nghiệp với nhiều chi nhánh. Dữ liệu isolate theo chi nhánh cho nhân viên, HQ (Admin) xem toàn bộ.

## 2. Tech Stack

| Layer | Technology |
|-------|-----------|
| Mobile App | React Native (Expo) |
| Admin Portal | ReactJS (rsbuild) + shadcn/ui |
| Backend API | NestJS + Fastify adapter |
| Authentication | better-auth |
| Database | PostgreSQL |
| Cache / Queue backend | Redis 7.2 |
| ORM | Drizzle ORM |
| Job Queue | BullMQ |
| Monorepo | Turborepo + pnpm workspaces |
| Containerization | Docker + Docker Compose |

## 3. Project Structure (Monorepo)

```
smart-attendance/
├── apps/
│   ├── mobile/          # React Native (Expo) — nhân viên
│   ├── admin/           # ReactJS (rsbuild + shadcn) — Admin/Manager
│   └── api/             # NestJS + Fastify adapter
├── packages/
│   ├── shared/          # Zod schemas, types, constants
│   └── db/              # Drizzle ORM, migrations, seed data
├── docker-compose.yml
├── turbo.json
└── pnpm-workspace.yaml
```

## 4. Database Schema

### 4.1 better-auth tables (managed by better-auth)

- **`user`** — better-auth base table, extended with: `role` (enum: admin/manager/employee), `branch_id`, `status`, `avatar`, `employee_code`
- **`session`** — better-auth managed, Redis-backed
- **`account`** — better-auth managed (OAuth providers)
- **`verification`** — better-auth managed (email verification, password reset)

### 4.2 Application tables

**`branches`**
- id, name, address, latitude, longitude, geofence_radius
- location_method (enum: `wifi_only` | `gps_only` | `both`, default: `wifi_only`)
- work_schedule (JSONB) — giờ làm theo từng ngày trong tuần
  ```json
  {
    "monday": { "check_in": "08:00", "check_out": "17:00" },
    "tuesday": { "check_in": "08:00", "check_out": "17:00" },
    "saturday": { "check_in": "08:00", "check_out": "12:00" },
    "sunday": null
  }
  ```
- created_at, updated_at

**`branch_wifi_configs`**
- id, branch_id (FK), ssid, bssid
- created_at

**`devices`**
- id, user_id (FK → user), device_fingerprint, device_name, platform (ios/android)
- bound_at, last_change_at (cooldown 3 ngày giữa các lần đổi device)
- is_active (boolean)

**`attendance_records`**
- id, user_id (FK → user), branch_id (FK)
- check_in_at (timestamp), check_out_at (timestamp, nullable)
- check_in_method (enum: wifi/gps), check_out_method (enum: wifi/gps, nullable)
- status (enum: `on_time` | `late` | `early_leave` | `absent`)
- is_manual (boolean) — chấm công bù, không tính streak
- manual_reason (text, nullable)
- device_fingerprint, wifi_ssid, latitude, longitude
- created_at

**`leave_requests`**
- id, user_id (FK → user)
- type (enum: annual/sick/personal/unpaid)
- start_date, end_date, reason
- status (enum: pending/approved/rejected)
- approved_by (FK → user, nullable), approved_at
- created_at, updated_at

**`special_days`**
- id, type (enum: `holiday` | `branch_off` | `extra_work`)
- scope (enum: `system` | `branch`)
- branch_id (FK, nullable — null khi scope = system)
- date, title, description
- streak_mode (enum: `chill_day` | `all_hands` | `bonus_round`, chỉ dùng khi type = extra_work)
  - **Chill Day** — không ảnh hưởng streak (đi hay không đều không cộng/trừ)
  - **All Hands** — bắt buộc (không tham gia mất streak)
  - **Bonus Round** — tham gia được cộng streak, không tham gia không ảnh hưởng
- custom_schedule (JSONB, nullable) — override giờ check-in/out
- custom_location (JSONB, nullable) — override WiFi/GPS config nếu địa điểm khác chi nhánh
- created_by (FK → user), created_at

**`notifications`**
- id, user_id (FK → user)
- title, body, type (enum: checkin_reminder/checkout_reminder/late_alert/leave_status/overtime/streak_milestone/report)
- channel (enum: push/in_app/email/slack/telegram)
- is_read (boolean), read_at
- created_at

**`report_schedules`**
- id, name
- period_type (enum: weekly/monthly/quarterly/yearly)
- cutoff_config (JSONB) — `{ "day": 25, "time": "23:59" }` hoặc `{ "day_of_week": "friday", "time": "23:59" }` hoặc `{ "day": "last", "time": "23:59" }`
- cron_expression (auto-generated từ cutoff_config)
- format (enum: xlsx/pdf/both)
- recipients (JSONB — array of emails)
- branch_id (FK, nullable — null = toàn hệ thống)
- is_active (boolean)
- created_by (FK → user), created_at, updated_at

**`report_history`**
- id, schedule_id (FK → report_schedules, nullable — null nếu generate thủ công)
- period_start, period_end
- generated_at, file_url
- status (enum: success/failed/pending)
- sent_to (JSONB — array of emails)
- created_at

**`dashboard_layouts`**
- id, user_id (FK → user)
- layout_data (JSONB — react-grid-layout config)
- breakpoint (enum: lg/md/sm)
- created_at, updated_at

**`notification_preferences`**
- id, user_id (FK → user)
- notification_type (enum: checkin_reminder/checkout_reminder/late_alert/leave_status/overtime/streak_milestone/report)
- push_enabled (boolean, default true)
- in_app_enabled (boolean, default true)
- email_enabled (boolean, default false)
- created_at, updated_at

**`leaderboard_cache`**
- id, branch_id (FK, nullable — null cho system-wide)
- period (varchar — VD: "2026-W16", "2026-04")
- user_rankings (JSONB — array `{ user_id, on_time_streak, full_time_streak, score }`)
- branch_score (float, nullable — dùng cho ranking chi nhánh)
- updated_at

### 4.3 Indexes

- `attendance_records(user_id, check_in_at)` — lịch sử theo nhân viên
- `attendance_records(branch_id, check_in_at)` — lịch sử theo chi nhánh
- `attendance_records(check_in_at)` — query theo ngày (dashboard)
- `devices(user_id)` — lookup device binding
- `special_days(date, scope)` — check ngày đặc biệt khi check-in
- `leave_requests(user_id, status)` — đơn nghỉ phép pending
- `leaderboard_cache(branch_id, period)` — lookup ranking

## 5. Authentication & Device Binding

### 5.1 Authentication (better-auth)

- Email + password sign up/in
- Session quản lý bởi better-auth, store trong Redis
- Extend user table với role, branch_id, employee_code

### 5.2 Device Binding

**Flow:**
1. User login trên mobile → app gửi device fingerprint
2. Nếu chưa có device nào bind → bind ngay, lưu vào `devices`
3. Nếu đã có device khác đang bind:
   - Gửi confirm request tới device cũ (push notification)
   - Hoặc nhờ Admin unbind từ admin portal
4. Sau khi unbind + bind mới → ghi `last_change_at`
5. **Cooldown 3 ngày**: không cho đổi device nếu `last_change_at` < 3 ngày trước

**Rules:**
- 1 account chỉ bind 1 mobile device
- Vẫn có thể login trên web (admin portal) song song — web không cần bind
- Mỗi request check-in/out gửi kèm device_fingerprint → verify khớp với device đang bind

## 6. Location Verification

### 6.1 Phương thức (cấu hình per branch)

| Method | Cách verify |
|--------|-------------|
| `wifi_only` (default) | App đọc WiFi SSID/BSSID hiện tại → match với `branch_wifi_configs` |
| `gps_only` | App gửi lat/lng → check trong geofence_radius của branch |
| `both` | Phải match cả WiFi lẫn GPS |

### 6.2 Check location — chỉ 1 lần

- **KHÔNG** tracking location liên tục (hao pin)
- Chỉ check WiFi/GPS **1 lần tại thời điểm check-in/check-out**
- Notification nhắc check-in dựa trên thời gian (cron), không phải geofence

### 6.3 Anti-fraud

- Detect mock location (GPS spoofing) → block check-in + log
- Detect VPN/proxy → cảnh báo
- Device fingerprint phải match device đang bind
- Log toàn bộ: wifi_ssid, lat/lng, device_fingerprint vào attendance_records

## 7. Check-in / Check-out Flow

### 7.1 Auto Check-in (mở app)

1. User mở app
2. App kiểm tra: hôm nay đã check-in chưa?
3. Nếu chưa → check location (WiFi hoặc GPS tùy cấu hình branch)
4. Nếu location match → auto check-in → toast xác nhận
5. Ghi record với status dựa trên so sánh thời gian hiện tại vs giờ quy định

### 7.2 Auto Check-out

- Tương tự auto check-in — mở app cuối ngày, nếu chưa check-out + location match → auto check-out

### 7.3 Manual Check-in/out

- Nút bấm trên app nếu auto không trigger (VD: WiFi chưa kết nối kịp)
- Vẫn phải verify location

### 7.4 Chấm công bù

- Nhân viên submit form: ngày, giờ vào/ra, lý do
- **Không tính vào streak**
- Manager/Admin có thể review (optional)

### 7.5 Status logic

| Điều kiện | Status |
|-----------|--------|
| check_in_at ≤ giờ quy định AND check_out_at ≥ giờ quy định | `on_time` |
| check_in_at > giờ quy định | `late` |
| check_in_at ≤ giờ quy định AND check_out_at < giờ quy định | `early_leave` |
| check_in_at > giờ quy định AND check_out_at < giờ quy định | `late` (ưu tiên late) |
| Không check-in cả ngày | `absent` |

Status được tính lại khi check-out. Trước khi check-out, status tạm = `on_time` hoặc `late` dựa trên check-in.

## 8. Work Schedule & Special Days

### 8.1 Work Schedule (per branch)

- Cấu hình giờ check-in/check-out cho **từng ngày trong tuần**
- Ngày set `null` = ngày nghỉ, không yêu cầu check-in
- VD: Thứ 7 chỉ làm sáng (8:00-12:00), Chủ nhật nghỉ

### 8.2 Special Days

**Ngày lễ (holiday):**
- Admin tạo, scope = system → áp dụng toàn bộ
- Không yêu cầu check-in, không ảnh hưởng streak

**Nghỉ chi nhánh (branch_off):**
- Manager tạo, scope = branch → chỉ áp dụng 1 chi nhánh
- Không yêu cầu check-in, không ảnh hưởng streak

**Ngày làm đột xuất (extra_work):**
- Admin hoặc Manager tạo
- 3 streak modes:
  - **Chill Day** 😎 — Không ảnh hưởng streak dù đi hay không
  - **All Hands** ✊ — Bắt buộc, không tham gia mất streak
  - **Bonus Round** 🎯 — Tham gia được cộng streak, không tham gia không ảnh hưởng
- Cấu hình riêng:
  - custom_schedule: giờ check-in/out khác ngày thường
  - custom_location: WiFi/GPS override nếu địa điểm khác chi nhánh (mặc định dùng cấu hình chi nhánh)

## 9. Leave Management

- **Loại nghỉ phép:** Annual (phép năm), Sick (ốm), Personal (việc riêng), Unpaid (không lương)
- **Flow:** Employee tạo đơn → Manager approve/reject → Notification kết quả
- **Streak impact:**
  - Nghỉ phép có lương (annual, sick, personal — approved) → **giữ streak**
  - Nghỉ phép không lương (unpaid) → **reset streak**

## 10. Gamification & Leaderboard

### 10.1 Streak (2 loại)

| Streak | Điều kiện | Reset khi |
|--------|-----------|-----------|
| **On-time** (Đúng giờ) | check-in ≤ giờ quy định | Trễ, vắng, hoặc nghỉ không lương |
| **Full-time** (Đủ giờ) | check-in ≤ giờ quy định **VÀ** check-out ≥ giờ quy định | Trễ, sớm, vắng, hoặc nghỉ không lương |

**Rules:**
- Chấm công bù → **không tính** vào streak
- Ngày nghỉ theo lịch tuần → **bỏ qua** (không cộng không trừ)
- Ngày lễ / nghỉ chi nhánh → **bỏ qua**
- Nghỉ phép có lương (approved) → **giữ streak**
- Nghỉ phép không lương → **reset streak**
- Special day (extra_work) → theo streak_mode (Chill Day / All Hands / Bonus Round)

### 10.2 Leaderboard

- **Leaderboard nhân viên** — ranking trong chi nhánh, hiển thị trên mobile
- **Leaderboard chi nhánh** — ranking giữa các chi nhánh (trung bình điểm), admin HQ xem
- Scoring: weighted từ on-time streak, full-time streak, số ngày vắng, số lần trễ trong kỳ
- Cache trong Redis (`leaderboard_cache`), refresh daily hoặc per kỳ chốt

### 10.3 Badges

- "7-day On-time" / "30-day On-time" / "90-day On-time"
- "7-day Full-time" / "30-day Full-time"
- "Perfect Month" — cả tháng đủ giờ, không nghỉ ngoài phép

## 11. Notifications

### 11.1 Channels

- **Push notification** — Expo Notifications (mobile)
- **In-app** — Mobile + Admin portal
- **Email** — Báo cáo, thông báo quan trọng
- **Slack / Telegram** — Cấu hình tùy doanh nghiệp

### 11.2 Employee Notifications

| Event | Timing | Channel |
|-------|--------|---------|
| Nhắc check-in | X phút trước giờ (cấu hình, VD: 10 phút) | Push |
| Nhắc check-out | Cuối ngày nếu chưa check-out | Push |
| Cảnh báo overtime | Khi vượt giờ quy định | Push |
| Nghỉ phép approved/rejected | Realtime | Push + In-app |
| Streak milestone (7/30/90) | Khi đạt | Push + In-app |

### 11.3 Manager Notifications

| Event | Channel |
|-------|---------|
| Nhân viên check-in trễ | Push + In-app |
| Đơn nghỉ phép mới cần approve | Push + In-app |
| Đơn chấm công bù cần review | Push + In-app |
| Báo cáo tổng hợp chi nhánh (định kỳ) | Email |

### 11.4 Implementation

- BullMQ scheduled jobs cho notification theo thời gian (nhắc check-in trước X phút)
- BullMQ event-driven cho notification realtime
- Notification preferences per user — tắt/bật từng loại

## 12. Dashboard (Admin Portal)

### 12.1 Dynamic Dashboard (Admin)

- **react-grid-layout** — kéo thả widget, resize
- **Widgets định nghĩa sẵn:**
  - Tổng nhân viên đang làm hôm nay
  - Số người trễ / vắng / overtime
  - Trend chấm công theo tuần/tháng (chart)
  - So sánh chi nhánh (bar chart)
  - Top/bottom chi nhánh
  - Leaderboard preview
- Mỗi widget cho phép thay đổi option query (filter chi nhánh, khoảng thời gian)
- **Lưu layout** responsive per user per breakpoint (lg/md/sm) vào `dashboard_layouts`

### 12.2 Manager Dashboard

- Dashboard cố định cho chi nhánh: tổng nhân viên hôm nay, trễ, vắng, overtime
- Biểu đồ trend theo tuần
- Danh sách nhân viên hôm nay với status

## 13. Reports & Pay Periods

### 13.1 Pay Period (Kỳ chốt công)

Cấu hình linh hoạt:

| Loại kỳ | Cấu hình cutoff |
|----------|-----------------|
| Hàng tuần | Ngày trong tuần + giờ (VD: Thứ 6 23:59, Thứ 2 06:00) |
| Hàng tháng | Ngày trong tháng + giờ (VD: 25 23:59, 1 00:00, "last" = ngày cuối tháng) |
| Hàng quý | Dựa trên config tháng, gộp 3 tháng |
| Hàng năm | Gộp 12 tháng |

- Cho phép nhiều kỳ song song (weekly + monthly)
- Khi đến cutoff → BullMQ job auto generate báo cáo

### 13.2 Report Generation

- **Nội dung:** Tổng ngày công, giờ làm, overtime, số lần trễ, vắng, nghỉ phép, streak stats
- **Format:** Excel (.xlsx) và/hoặc PDF
- **Gửi tự động:** Theo cron, gửi email tới recipients đã cấu hình
- **Gửi thủ công:** Admin/Manager generate & preview bất kỳ lúc nào

## 14. Mobile App Screens

- **Home** — Trạng thái check-in hôm nay, giờ vào-ra, tổng giờ làm, nút check-in/out manual
- **Lịch sử** — Calendar view theo tháng, tap ngày xem chi tiết, status color-coded
- **Nghỉ phép** — Tạo đơn, xem trạng thái, số ngày phép còn lại
- **Chấm công bù** — Form bổ sung khi quên, ghi lý do
- **Leaderboard** — Ranking chi nhánh theo tuần/tháng, streak cá nhân, badges
- **Thông báo** — Danh sách notifications, mark read
- **Profile** — Thông tin cá nhân, device đang bind, đổi mật khẩu

## 15. Admin Portal Screens

### Manager view:
- Dashboard chi nhánh (widgets cố định)
- Chấm công chi nhánh (danh sách, filter status)
- Quản lý nhân viên (CRUD trong chi nhánh)
- Nghỉ phép (approve/reject, calendar view team)
- Chấm công bù (review)
- Leaderboard chi nhánh

### Admin view (HQ):
- Dynamic Dashboard (react-grid-layout)
- Quản lý chi nhánh (CRUD, cấu hình WiFi/GPS, work schedule, location method)
- Quản lý nhân viên (toàn hệ thống, filter chi nhánh)
- Báo cáo (cấu hình kỳ, cron, recipients, format, preview)
- Leaderboard toàn hệ thống
- Device management (xem/unbind)
- Notification settings (channels, templates)
- Special Days management

## 16. API Modules (NestJS)

| Module | Chức năng |
|--------|-----------|
| `auth` | better-auth integration, device binding |
| `branches` | CRUD chi nhánh, WiFi/GPS config, work schedule |
| `attendance` | Check-in/out, auto check-in logic, chấm công bù, lịch sử |
| `leave` | CRUD nghỉ phép, approval flow |
| `special-days` | CRUD ngày đặc biệt (holiday, branch_off, extra_work) |
| `reports` | Generate xlsx/pdf, schedule config, email delivery |
| `dashboard` | Save/load layout, widget data endpoints |
| `leaderboard` | Ranking nhân viên/chi nhánh, scoring |
| `notifications` | Push (Expo), in-app, email, Slack, Telegram |
| `devices` | Bind/unbind, cooldown logic |
| `users` | User management (extend better-auth) |

**API Conventions:**
- RESTful endpoints
- Cursor-based pagination cho list lớn
- Response format: `{ data, meta, error }`
- Validation: Zod schemas (shared package)
- Guard-based authorization (NestJS guards)

## 17. Authorization (3-tier)

| Role | Scope | Capabilities |
|------|-------|-------------|
| **Admin** | Toàn hệ thống (HQ) | CRUD chi nhánh, tất cả users, toàn bộ data, cấu hình báo cáo, unbind device, leaderboard toàn hệ thống, special days (system scope) |
| **Manager** | Chi nhánh được gán | Nhân viên chi nhánh, approve nghỉ phép, báo cáo chi nhánh, leaderboard chi nhánh, special days (branch scope) |
| **Employee** | Cá nhân | Check-in/out, lịch sử cá nhân, xin nghỉ phép, chấm công bù, xem leaderboard chi nhánh |

## 18. Docker & Deployment

- `docker-compose.yml`: PostgreSQL + Redis + API (multi-stage build)
- `.env.example` đầy đủ, không commit secrets
- `docker-compose up` chạy toàn bộ hệ thống
- API: multi-stage Dockerfile (build → production)

## 19. Git Flow

- `main` ← `develop` ← `feature/*` | `release/*` | `hotfix/*`
- Mỗi feature = 1 branch + PR + review
- Conventional Commits

## 20. Scale Strategy

- **Database:** Indexes tối ưu cho query patterns chính, JSONB cho flexible config
- **API:** Cursor-based pagination, Redis cache cho leaderboard/dashboard widgets
- **Queue:** BullMQ cho background jobs (reports, notifications) — không block API
- **Peak 5000 CCU:** NestJS + Fastify adapter cho throughput cao, Redis session store, connection pooling PostgreSQL
