# Smart Attendance — Master Plan

> **Timeline:** 5 ngày làm việc (16/04 - 22/04/2026)
> **Scope:** 100 chi nhánh, 5.000 nhân viên
> **Spec:** `docs/superpowers/specs/2026-04-16-smart-attendance-design.md`

---

## Tổng quan Sprint

| Sprint | Ngày | Focus | Output |
|--------|------|-------|--------|
| **Sprint 1** | Day 1 (16/04) | Foundation | Monorepo, DB, Auth, Device binding, Docker |
| **Sprint 2** | Day 2 (17/04) | Core Business Logic | Branch CRUD, Work schedule, Attendance check-in/out, Special Days |
| **Sprint 3** | Day 3 (18/04) | Features | Leave management, Gamification (streak + leaderboard), Notifications |
| **Sprint 4** | Day 4 (21/04) | Admin Portal | ReactJS app, Dashboard, Quản lý, Báo cáo UI |
| **Sprint 5** | Day 5 (22/04) | Mobile App + Polish | React Native app, Auto check-in, Push notifications, Demo prep |

---

## Sprint 1: Foundation (Day 1)

**Goal:** Hệ thống chạy được end-to-end — monorepo build, DB có data, API xác thực được, Docker 1-click.

### Task 1.1: Monorepo Scaffolding
- [ ] Init pnpm workspace + turbo.json
- [ ] Root package.json với scripts (dev/build/test/db:*)
- [ ] .gitignore, .env.example
- [ ] CLAUDE.md (conventions, commands)
- [ ] **Commit:** `chore: scaffold monorepo with turborepo and pnpm workspaces`

### Task 1.2: Shared Package
- [ ] `packages/shared` — package.json, tsconfig
- [ ] Enums: UserRole, LocationMethod, AttendanceStatus, CheckMethod, LeaveType, LeaveStatus, SpecialDayType, SpecialDayScope, StreakMode, NotificationType, NotificationChannel, ReportPeriodType, ReportFormat, ReportStatus, DashboardBreakpoint, DevicePlatform
- [ ] Types: ApiResponse<T>, ApiError, ApiResult<T>
- [ ] Zod schemas: registerSchema, loginSchema, bindDeviceSchema
- [ ] **Commit:** `feat: add shared package with enums, types, and zod schemas`

### Task 1.3: Database Package — Config & Connection
- [ ] `packages/db` — package.json, tsconfig, drizzle.config.ts
- [ ] Connection utility (createDb, Database type)
- [ ] **Commit:** `feat: add db package with drizzle config and connection`

### Task 1.4: Database Schema — Auth (better-auth compatible)
- [ ] Tables: user (extended), session, account, verification
- [ ] Custom fields: role, branchId, employeeCode, status
- [ ] **Commit:** `feat: add better-auth compatible schema with user extensions`

### Task 1.5: Database Schema — Application Tables
- [ ] branches, branch_wifi_configs
- [ ] devices
- [ ] attendance_records (indexes: user+checkin, branch+checkin, checkin)
- [ ] leave_requests (index: user+status)
- [ ] special_days (index: date+scope)
- [ ] notifications, notification_preferences
- [ ] report_schedules, report_history
- [ ] dashboard_layouts
- [ ] leaderboard_cache (index: branch+period)
- [ ] **Commit:** `feat: add all application database schemas with indexes`

### Task 1.6: Migration & Seed Data
- [ ] Generate Drizzle migration
- [ ] Seed: 1 admin, 2 managers, 20 employees, 5 branches with WiFi configs
- [ ] Verify migration up/down
- [ ] **Commit:** `feat: add database migrations and seed data`

### Task 1.7: NestJS API Bootstrap
- [ ] NestJS + Fastify adapter setup
- [ ] Health check endpoint (GET /health)
- [ ] Vitest config
- [ ] Unit test cho health endpoint
- [ ] **Commit:** `feat: bootstrap NestJS API with Fastify adapter and health endpoint`

### Task 1.8: Database Module
- [ ] Global DatabaseModule (Drizzle connection provider)
- [ ] Inject vào AppModule
- [ ] **Commit:** `feat: add global database module with Drizzle connection`

### Task 1.9: Common — Filters & Decorators
- [ ] GlobalExceptionFilter (format: { data, meta, error })
- [ ] @CurrentUser() decorator
- [ ] @Public() decorator
- [ ] **Commit:** `feat: add global exception filter and current-user decorator`

### Task 1.10: Auth Module
- [ ] better-auth instance (Drizzle adapter, credential provider)
- [ ] AuthService (init, handler proxy)
- [ ] AuthController (proxy all /api/auth/* to better-auth)
- [ ] AuthGuard (global, session-based, skip @Public())
- [ ] Unit tests cho AuthGuard (public route, no session, valid session)
- [ ] **Commit:** `feat: add auth module with better-auth integration and auth guard`

### Task 1.11: Device Binding Module
- [ ] DevicesService: bindDevice, unbindDevice, getActiveDevice, getUserDevices
- [ ] Cooldown logic (3 ngày giữa các lần đổi)
- [ ] DevicesController: POST /bind, DELETE /:id/unbind, GET /my, GET /active
- [ ] Zod validation
- [ ] Unit tests cho DevicesService (bind new, same fingerprint, cooldown, unbind)
- [ ] **Commit:** `feat: add device binding module with cooldown logic`

### Task 1.12: Docker Setup
- [ ] Dockerfile multi-stage (build → production)
- [ ] docker-compose.yml (PostgreSQL + Redis + API)
- [ ] Verify `docker-compose up` works
- [ ] **Commit:** `feat: add Docker multi-stage build and docker-compose setup`

### Task 1.13: E2E Smoke Test
- [ ] GET /health → 200
- [ ] GET /api/devices/my → 401 (no auth)
- [ ] **Commit:** `test: add E2E smoke tests for health and auth guard`

### Task 1.14: App Placeholders
- [ ] `apps/admin/package.json` (placeholder)
- [ ] `apps/mobile/package.json` (placeholder)
- [ ] Verify `pnpm build` works across workspace
- [ ] **Commit:** `chore: add placeholder packages for admin and mobile apps`

**Sprint 1 Output:** 14 commits, API chạy với auth + device binding, Docker ready

---

## Sprint 2: Core Business Logic (Day 2)

**Goal:** API đầy đủ cho Branch management, Work schedule, Special Days, và Attendance (check-in/out).

### Task 2.1: Branch Module — CRUD
- [ ] BranchesService: create, findAll (pagination), findById, update, delete
- [ ] BranchesController: POST/GET/GET:id/PATCH/DELETE /api/branches
- [ ] Role guard: Admin only cho create/update/delete
- [ ] Zod schemas: createBranchSchema, updateBranchSchema
- [ ] Unit tests
- [ ] **Commit:** `feat: add branch CRUD module with role-based access`

### Task 2.2: Branch WiFi Config
- [ ] BranchWifiService: addWifi, removeWifi, getByBranch
- [ ] Controller: POST/DELETE/GET /api/branches/:id/wifi
- [ ] Unit tests
- [ ] **Commit:** `feat: add branch WiFi configuration management`

### Task 2.3: Work Schedule Config
- [ ] Endpoint: PATCH /api/branches/:id/schedule
- [ ] Validation: JSON structure { monday: { check_in, check_out } | null, ... }
- [ ] Zod schema: workScheduleSchema
- [ ] Unit tests
- [ ] **Commit:** `feat: add work schedule configuration per branch`

### Task 2.4: Special Days Module
- [ ] SpecialDaysService: create, findByDateRange, findByBranch, update, delete
- [ ] 3 types: holiday (system), branch_off (branch), extra_work (system/branch)
- [ ] 3 streak modes: chill_day, all_hands, bonus_round
- [ ] custom_schedule + custom_location support
- [ ] Controller: CRUD /api/special-days
- [ ] Role guard: Admin = system scope, Manager = branch scope
- [ ] Zod schemas
- [ ] Unit tests
- [ ] **Commit:** `feat: add special days module with streak modes`

### Task 2.5: Attendance Module — Check-in
- [ ] AttendanceService: checkIn(userId, branchId, method, deviceFingerprint, locationData)
- [ ] Logic: verify device binding, verify location (WiFi SSID match hoặc GPS geofence), determine status (on_time/late)
- [ ] Controller: POST /api/attendance/check-in
- [ ] Zod schema: checkInSchema (method, wifiSsid, latitude, longitude, deviceFingerprint)
- [ ] Unit tests: on_time, late, invalid location, wrong device
- [ ] **Commit:** `feat: add attendance check-in with location verification`

### Task 2.6: Attendance Module — Check-out
- [ ] AttendanceService: checkOut(userId, method, locationData)
- [ ] Logic: find today's record, verify location, update status (recalculate: on_time if both ok, early_leave if checkout early, keep late if checkin was late)
- [ ] Controller: POST /api/attendance/check-out
- [ ] Unit tests: normal checkout, early leave, already checked out
- [ ] **Commit:** `feat: add attendance check-out with status recalculation`

### Task 2.7: Attendance Module — Manual (Chấm công bù)
- [ ] AttendanceService: createManualRecord(userId, date, checkIn, checkOut, reason)
- [ ] Flag: is_manual = true (không tính streak)
- [ ] Controller: POST /api/attendance/manual
- [ ] Zod schema: manualAttendanceSchema
- [ ] Unit tests
- [ ] **Commit:** `feat: add manual attendance (chấm công bù)`

### Task 2.8: Attendance Module — History
- [ ] AttendanceService: getByUser(userId, dateRange, pagination), getByBranch(branchId, dateRange, pagination)
- [ ] Cursor-based pagination
- [ ] Controller: GET /api/attendance/me, GET /api/attendance/branch/:id
- [ ] Role guard: employee = me only, manager = own branch, admin = all
- [ ] Unit tests
- [ ] **Commit:** `feat: add attendance history with pagination and role-based access`

### Task 2.9: Daily Status Check — Absent Marking
- [ ] AbsentService: markAbsentForDate(date) — BullMQ scheduled job
- [ ] Logic: find users who didn't check-in today (excluding: leave, special day off, day off in schedule)
- [ ] Create attendance_record with status = absent
- [ ] Register job in module
- [ ] Unit tests
- [ ] **Commit:** `feat: add daily absent marking via BullMQ job`

### Task 2.10: Users Module — Basic Management
- [ ] UsersService: findAll (pagination, filter by branch/role), findById, update (role, branch, status)
- [ ] Controller: GET/PATCH /api/users
- [ ] Role guard: Admin = all, Manager = own branch employees
- [ ] Unit tests
- [ ] **Commit:** `feat: add users management module`

**Sprint 2 Output:** 10 commits, Full attendance flow working, branch management complete

---

## Sprint 3: Features (Day 3)

**Goal:** Leave management, Gamification (streak + leaderboard + badges), Notification system.

### Task 3.1: Leave Module — CRUD & Approval
- [ ] LeaveService: create, findByUser, findByBranch (pending), approve, reject
- [ ] Validation: start_date < end_date, no overlapping leaves
- [ ] Controller: POST/GET /api/leaves, PATCH /api/leaves/:id/approve, PATCH /api/leaves/:id/reject
- [ ] Role guard: Employee = create + view own, Manager = approve/reject branch, Admin = all
- [ ] Unit tests
- [ ] **Commit:** `feat: add leave management with approval flow`

### Task 3.2: Leave — Balance Tracking
- [ ] LeaveService: getBalance(userId, year) — count used days by type
- [ ] Config: default annual leave days (có thể hardcode 12 trước, config sau)
- [ ] Controller: GET /api/leaves/balance
- [ ] Unit tests
- [ ] **Commit:** `feat: add leave balance tracking`

### Task 3.3: Streak Calculation Service
- [ ] StreakService: calculateStreak(userId, date)
- [ ] Logic chi tiết:
  - Duyệt ngược từ date, đếm consecutive days
  - **On-time streak:** check_in ≤ giờ quy định
  - **Full-time streak:** check_in ≤ giờ quy định AND check_out ≥ giờ quy định
  - Skip ngày nghỉ theo lịch (work_schedule sunday = null)
  - Skip ngày lễ / branch_off
  - Nghỉ phép có lương (annual/sick/personal, approved) → giữ streak
  - Nghỉ phép không lương → reset
  - Chấm công bù → không tính
  - Special day extra_work: chill_day = skip, all_hands = tính, bonus_round = tính nếu có mặt / skip nếu không
- [ ] Unit tests (nhiều case):
  - 5 ngày liên tiếp đúng giờ
  - Reset khi trễ
  - Skip weekend
  - Skip holiday
  - Giữ streak khi nghỉ phép có lương
  - Reset khi nghỉ không lương
  - Bonus Round: có mặt → cộng, vắng → skip
  - All Hands: vắng → reset
  - Chill Day: không ảnh hưởng
- [ ] **Commit:** `feat: add streak calculation service with full business rules`

### Task 3.4: Leaderboard Service
- [ ] LeaderboardService: calculateBranchLeaderboard(branchId, period), calculateSystemLeaderboard(period)
- [ ] Scoring: weighted(on_time_streak * 3 + full_time_streak * 5 - late_count * 2 - absent_count * 5)
- [ ] Cache kết quả vào leaderboard_cache (Redis + DB)
- [ ] Controller: GET /api/leaderboard/branch/:id, GET /api/leaderboard/system
- [ ] Role guard: Employee = own branch, Manager = own branch, Admin = system
- [ ] Unit tests
- [ ] **Commit:** `feat: add leaderboard with scoring and caching`

### Task 3.5: Leaderboard — Refresh Job
- [ ] BullMQ scheduled job: refresh leaderboard daily (hoặc configurable)
- [ ] Refresh tất cả branch + system leaderboard
- [ ] Register trong module
- [ ] **Commit:** `feat: add scheduled leaderboard refresh job`

### Task 3.6: Badges Service
- [ ] BadgesService: checkAndAwardBadges(userId)
- [ ] Badge definitions:
  - "7-day On-time" / "30-day On-time" / "90-day On-time"
  - "7-day Full-time" / "30-day Full-time"
  - "Perfect Month" — cả tháng đủ giờ, không nghỉ ngoài phép
- [ ] Lưu badges đã đạt (có thể dùng JSONB field trên user hoặc table riêng)
- [ ] Controller: GET /api/badges/me
- [ ] Unit tests
- [ ] **Commit:** `feat: add badges system with milestone achievements`

### Task 3.7: Notification Module — Core
- [ ] NotificationService: create, markAsRead, findByUser (pagination), countUnread
- [ ] Controller: GET /api/notifications, PATCH /api/notifications/:id/read, GET /api/notifications/unread-count
- [ ] Unit tests
- [ ] **Commit:** `feat: add notification module with in-app notifications`

### Task 3.8: Notification — Preferences
- [ ] NotificationPreferencesService: getPreferences(userId), updatePreference(userId, type, channels)
- [ ] Controller: GET/PATCH /api/notifications/preferences
- [ ] Default preferences khi user mới tạo
- [ ] Unit tests
- [ ] **Commit:** `feat: add notification preferences management`

### Task 3.9: Notification — Push (Expo)
- [ ] ExpoPushService: sendPushNotification(userId, title, body)
- [ ] Lưu Expo push token khi user đăng ký (thêm field push_token vào devices table hoặc table riêng)
- [ ] Controller: POST /api/notifications/register-push-token
- [ ] Integration với BullMQ (queue notification jobs)
- [ ] **Commit:** `feat: add Expo push notification service`

### Task 3.10: Notification — Scheduled Reminders
- [ ] BullMQ jobs:
  - Check-in reminder: X phút trước giờ (cấu hình per user/branch)
  - Check-out reminder: cuối ngày nếu chưa check-out
  - Overtime alert: khi vượt giờ quy định
- [ ] Logic: query work_schedule, tính thời gian trigger, schedule job
- [ ] **Commit:** `feat: add scheduled notification reminders via BullMQ`

### Task 3.11: Notification — Event-Driven
- [ ] Trigger notifications khi:
  - Employee check-in trễ → notify manager
  - Leave request tạo mới → notify manager
  - Leave approved/rejected → notify employee
  - Manual attendance submitted → notify manager
  - Streak milestone reached → notify employee
- [ ] NestJS EventEmitter hoặc direct service calls
- [ ] **Commit:** `feat: add event-driven notifications for attendance and leave events`

### Task 3.12: Notification — Email Channel
- [ ] EmailService: sendEmail(to, subject, html)
- [ ] Dùng nodemailer hoặc provider (config via env)
- [ ] Integration vào NotificationService (check preferences trước khi gửi)
- [ ] **Commit:** `feat: add email notification channel`

**Sprint 3 Output:** 12 commits, Gamification working, Notification system complete

---

## Sprint 4: Admin Portal (Day 4)

**Goal:** Admin portal hoàn chỉnh với dynamic dashboard, quản lý, và báo cáo.

### Task 4.1: Admin App Setup
- [ ] Init ReactJS + rsbuild
- [ ] shadcn/ui setup
- [ ] TanStack Query + TanStack Router
- [ ] Auth context (better-auth client)
- [ ] Base layout (sidebar, header, responsive)
- [ ] **Commit:** `feat: scaffold admin portal with rsbuild, shadcn, and auth`

### Task 4.2: Auth Pages
- [ ] Login page
- [ ] Route guard (redirect nếu chưa login)
- [ ] Role-based route guard (admin vs manager)
- [ ] **Commit:** `feat: add admin portal login and route guards`

### Task 4.3: Branch Management Pages
- [ ] Branch list (TanStack Table, sort, filter, pagination)
- [ ] Branch create/edit form (name, address, location, WiFi configs, work schedule per day)
- [ ] Branch detail view
- [ ] **Commit:** `feat: add branch management pages`

### Task 4.4: Employee Management Pages
- [ ] Employee list (filter by branch, role, status)
- [ ] Employee create/edit form
- [ ] Device management (view bound device, unbind button)
- [ ] **Commit:** `feat: add employee management pages`

### Task 4.5: Attendance Pages
- [ ] Daily attendance view per branch (table with status badges)
- [ ] Date picker filter
- [ ] Manual attendance review list
- [ ] **Commit:** `feat: add attendance management pages`

### Task 4.6: Leave Management Pages
- [ ] Pending leave requests list (for manager/admin)
- [ ] Approve/Reject actions
- [ ] Team calendar view (who's off when)
- [ ] **Commit:** `feat: add leave management pages`

### Task 4.7: Special Days Management
- [ ] Calendar view of special days
- [ ] Create form: type (holiday/branch_off/extra_work), scope, streak mode, custom schedule/location
- [ ] **Commit:** `feat: add special days management pages`

### Task 4.8: Leaderboard Pages
- [ ] Branch leaderboard (employee rankings within branch)
- [ ] System leaderboard (branch rankings, admin only)
- [ ] Period selector (tuần/tháng)
- [ ] Streak & badge display
- [ ] **Commit:** `feat: add leaderboard pages`

### Task 4.9: Report Module — Backend
- [ ] ReportService: generateReport(scheduleId), generateManualReport(options)
- [ ] Excel generation (exceljs): attendance summary, hours, late/absent counts, streak stats
- [ ] PDF generation (pdfkit hoặc puppeteer): formatted report
- [ ] BullMQ job: auto-generate on cron
- [ ] Controller: POST /api/reports/generate, GET /api/reports/history
- [ ] **Commit:** `feat: add report generation service with Excel and PDF`

### Task 4.10: Report Schedule — Backend
- [ ] ReportScheduleService: create, update, delete, findAll
- [ ] Auto-generate cron expression từ cutoff_config
- [ ] Email delivery via NotificationService
- [ ] Controller: CRUD /api/report-schedules
- [ ] **Commit:** `feat: add report schedule management with cron jobs`

### Task 4.11: Report Pages — Frontend
- [ ] Report schedule config form (period type, cutoff, recipients, format)
- [ ] Report history list
- [ ] Manual report generation with preview
- [ ] Download button (xlsx/pdf)
- [ ] **Commit:** `feat: add report configuration and history pages`

### Task 4.12: Dynamic Dashboard — Widgets
- [ ] Dashboard widget data endpoints:
  - GET /api/dashboard/today-summary (total present, late, absent, overtime)
  - GET /api/dashboard/trend (weekly/monthly chart data)
  - GET /api/dashboard/branch-comparison
  - GET /api/dashboard/top-branches
  - GET /api/dashboard/leaderboard-preview
- [ ] Filter params: branch_id, date range
- [ ] **Commit:** `feat: add dashboard widget data endpoints`

### Task 4.13: Dynamic Dashboard — Frontend
- [ ] react-grid-layout integration
- [ ] Widget components: StatCard, TrendChart, BranchComparison, TopBranches, LeaderboardPreview
- [ ] Widget picker (add new widget)
- [ ] Widget options (change query params per widget)
- [ ] Save/load layout per user per breakpoint (lg/md/sm)
- [ ] Manager: fixed dashboard (chi nhánh)
- [ ] Admin: draggable dashboard (toàn hệ thống)
- [ ] **Commit:** `feat: add dynamic dashboard with react-grid-layout`

### Task 4.14: Notification Settings Page
- [ ] Channel configuration (email SMTP, Slack webhook, Telegram bot token)
- [ ] Notification template preview
- [ ] **Commit:** `feat: add notification settings page`

**Sprint 4 Output:** 14 commits, Admin portal hoàn chỉnh

---

## Sprint 5: Mobile App + Polish (Day 5)

**Goal:** Mobile app hoàn chỉnh, push notifications, UI polish, Docker final test, demo prep.

### Task 5.1: Mobile App Setup
- [ ] Init Expo (managed workflow)
- [ ] Navigation (Expo Router)
- [ ] Auth context (better-auth client for React Native)
- [ ] Base theme & components
- [ ] **Commit:** `feat: scaffold mobile app with Expo and navigation`

### Task 5.2: Login & Device Binding
- [ ] Login screen
- [ ] Auto device binding on first login
- [ ] Device change flow (show warning, confirm)
- [ ] **Commit:** `feat: add mobile login with device binding`

### Task 5.3: Home Screen — Auto Check-in/out
- [ ] Home screen: today's status, work hours, check-in/out button
- [ ] Auto check-in logic on app open:
  1. Check if already checked in today
  2. Get WiFi SSID (hoặc GPS tùy config)
  3. Verify match → auto check-in → toast
- [ ] Auto check-out: tương tự cuối ngày
- [ ] Anti-fraud: mock location detect, VPN detect, device fingerprint verify
- [ ] **Commit:** `feat: add home screen with auto check-in/out`

### Task 5.4: Attendance History Screen
- [ ] Calendar view (monthly)
- [ ] Color-coded days (green = on_time, yellow = late, red = absent, blue = leave)
- [ ] Tap day → detail modal (check-in/out time, status, method)
- [ ] **Commit:** `feat: add attendance history calendar view`

### Task 5.5: Manual Attendance Screen
- [ ] Form: chọn ngày, giờ vào/ra, lý do
- [ ] Validation: chỉ cho phép ngày trong quá khứ, lý do bắt buộc
- [ ] Submit → toast confirmation
- [ ] **Commit:** `feat: add manual attendance (chấm công bù) screen`

### Task 5.6: Leave Request Screen
- [ ] Tạo đơn nghỉ phép: type, date range, reason
- [ ] Leave balance display
- [ ] Danh sách đơn đã submit (pending/approved/rejected)
- [ ] **Commit:** `feat: add leave request screen with balance display`

### Task 5.7: Leaderboard Screen
- [ ] Branch leaderboard (ranking table)
- [ ] My streak display (on-time + full-time)
- [ ] Badges collection
- [ ] Period selector (tuần/tháng)
- [ ] **Commit:** `feat: add leaderboard and badges screen`

### Task 5.8: Notifications Screen
- [ ] Notification list (infinite scroll)
- [ ] Mark as read on tap
- [ ] Unread count badge on tab bar
- [ ] **Commit:** `feat: add notifications screen`

### Task 5.9: Push Notifications
- [ ] Register Expo push token on login
- [ ] Handle push notification received (foreground + background)
- [ ] Deep link from notification → relevant screen
- [ ] **Commit:** `feat: add push notification handling`

### Task 5.10: Profile Screen
- [ ] User info display
- [ ] Bound device info
- [ ] Change password
- [ ] Notification preferences toggle
- [ ] **Commit:** `feat: add profile screen with device and notification settings`

### Task 5.11: Integration Testing & Bug Fixes
- [ ] Test full flow: login → check-in → check-out → view history
- [ ] Test leave flow: create → approve (admin portal) → verify on mobile
- [ ] Test device binding flow
- [ ] Test leaderboard updates
- [ ] Fix bugs discovered
- [ ] **Commit:** `fix: integration testing bug fixes`

### Task 5.12: Docker Final & Seed Enhancement
- [ ] Verify `docker-compose up` starts everything
- [ ] Enhance seed data: 100 branches, realistic attendance records, leaderboard data
- [ ] README.md setup guide
- [ ] **Commit:** `chore: finalize docker setup and enhance seed data`

### Task 5.13: Demo Prep
- [ ] PROMPT_LOG.md (compile từ prompt/logs/)
- [ ] Verify git flow: branch history, conventional commits
- [ ] README.md: architecture diagram, setup guide, scale strategy
- [ ] Prep demo scenario (5-10 min walkthrough)
- [ ] **Commit:** `docs: add README, PROMPT_LOG, and demo preparation`

**Sprint 5 Output:** 13 commits, Mobile app complete, Everything polished for submission

---

## Dependency Graph

```
Sprint 1: Foundation
    ├── Monorepo → Shared → DB → Schema → Migration → Seed
    └── NestJS → DB Module → Auth → Device Binding → Docker

Sprint 2: Core Business (depends on Sprint 1)
    ├── Branch CRUD → WiFi Config → Work Schedule
    ├── Special Days
    ├── Users Module
    └── Attendance → Check-in → Check-out → Manual → History → Absent Job

Sprint 3: Features (depends on Sprint 2)
    ├── Leave → Balance
    ├── Streak → Leaderboard → Badges
    └── Notification Core → Preferences → Push → Scheduled → Event-Driven → Email

Sprint 4: Admin Portal (depends on Sprint 1-3 APIs)
    ├── App Setup → Auth Pages
    ├── Branch/Employee/Attendance/Leave/Special Days Pages
    ├── Report Backend → Report Schedule → Report Pages
    └── Dashboard Widgets Backend → Dynamic Dashboard Frontend

Sprint 5: Mobile App (depends on Sprint 1-3 APIs)
    ├── App Setup → Login → Home (Auto Check-in)
    ├── History → Manual → Leave → Leaderboard → Notifications → Profile
    └── Integration Test → Docker Final → Demo Prep
```

**Note:** Sprint 4 và Sprint 5 có thể làm song song (cả hai chỉ phụ thuộc Sprint 1-3 APIs).

---

## Risk & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| better-auth + NestJS integration phức tạp | Delay Sprint 1 | Fallback: custom JWT auth nếu cần |
| react-grid-layout responsive phức tạp | Delay Sprint 4 | MVP: fixed layout trước, drag-drop sau |
| Expo WiFi SSID API hạn chế trên iOS | Chặn auto check-in iOS | Fallback: GPS, hoặc manual check-in |
| Report generation chậm với data lớn | UX kém | BullMQ background job + notify khi xong |
| Thời gian 5 ngày quá tight | Thiếu features | Ưu tiên core (Sprint 1-3), MVP frontend |

---

## Definition of Done

Mỗi sprint phải đạt:
- [ ] Tất cả tests pass
- [ ] Code committed với conventional commits
- [ ] API endpoints hoạt động đúng
- [ ] Docker compose vẫn chạy
- [ ] Không có regressions
