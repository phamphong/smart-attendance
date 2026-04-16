# Plan 1: Foundation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set up monorepo infrastructure, database schema with migrations, NestJS API with better-auth authentication, device binding, and Docker deployment.

**Architecture:** Turborepo + pnpm monorepo with 3 apps (api, admin, mobile) and 2 shared packages (shared, db). NestJS + Fastify adapter for API. Drizzle ORM for type-safe DB access. better-auth for authentication with Redis-backed sessions. Device binding with 3-day cooldown.

**Tech Stack:** Turborepo, pnpm, NestJS, Fastify, Drizzle ORM, PostgreSQL, Redis 7.2, better-auth, Zod, Vitest, Docker

---

## File Structure

```
smart-attendance/
├── package.json                          # Root workspace config
├── pnpm-workspace.yaml                   # pnpm workspace definition
├── turbo.json                            # Turborepo pipeline config
├── .gitignore
├── .env.example
├── docker-compose.yml                    # PostgreSQL + Redis + API
├── apps/
│   └── api/
│       ├── package.json
│       ├── tsconfig.json
│       ├── Dockerfile                    # Multi-stage build
│       ├── src/
│       │   ├── main.ts                   # NestJS bootstrap with Fastify
│       │   ├── app.module.ts             # Root module
│       │   ├── app.controller.ts         # Health check
│       │   ├── app.controller.spec.ts
│       │   ├── common/
│       │   │   ├── guards/
│       │   │   │   ├── auth.guard.ts     # better-auth session guard
│       │   │   │   └── auth.guard.spec.ts
│       │   │   ├── decorators/
│       │   │   │   └── current-user.decorator.ts
│       │   │   └── filters/
│       │   │       └── http-exception.filter.ts
│       │   ├── auth/
│       │   │   ├── auth.module.ts
│       │   │   ├── auth.service.ts
│       │   │   ├── auth.controller.ts
│       │   │   ├── auth.controller.spec.ts
│       │   │   ├── better-auth.ts        # better-auth instance config
│       │   │   └── dto/
│       │   │       ├── register.dto.ts
│       │   │       └── login.dto.ts
│       │   └── devices/
│       │       ├── devices.module.ts
│       │       ├── devices.service.ts
│       │       ├── devices.service.spec.ts
│       │       ├── devices.controller.ts
│       │       ├── devices.controller.spec.ts
│       │       └── dto/
│       │           └── bind-device.dto.ts
│       └── test/
│           └── app.e2e-spec.ts           # E2E smoke test
├── packages/
│   ├── shared/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── enums.ts                  # All shared enums
│   │       ├── schemas/
│   │       │   ├── auth.schema.ts        # Zod schemas for auth DTOs
│       │       │   └── device.schema.ts      # Zod schemas for device DTOs
│   │       └── types/
│   │           ├── api-response.ts       # { data, meta, error } type
│   │           └── index.ts
│   └── db/
│       ├── package.json
│       ├── tsconfig.json
│       ├── drizzle.config.ts
│       ├── src/
│       │   ├── index.ts                  # DB connection + export schemas
│       │   ├── connection.ts             # Drizzle + PostgreSQL connection
│       │   ├── schema/
│       │   │   ├── index.ts              # Re-export all schemas
│       │   │   ├── auth.ts               # better-auth tables (user, session, account, verification)
│       │   │   ├── branch.ts             # branches, branch_wifi_configs
│       │   │   ├── device.ts             # devices
│       │   │   ├── attendance.ts         # attendance_records
│       │   │   ├── leave.ts              # leave_requests
│       │   │   ├── special-day.ts        # special_days
│       │   │   ├── notification.ts       # notifications, notification_preferences
│       │   │   ├── report.ts             # report_schedules, report_history
│       │   │   ├── dashboard.ts          # dashboard_layouts
│       │   │   └── leaderboard.ts        # leaderboard_cache
│       │   └── seed.ts                   # Seed data script
│       └── drizzle/                      # Generated migrations
└── CLAUDE.md
```

---

## Task 1: Monorepo Scaffolding

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `.gitignore`, `.env.example`, `CLAUDE.md`

- [ ] **Step 1: Create root package.json**

```json
{
  "name": "smart-attendance",
  "private": true,
  "scripts": {
    "dev": "turbo dev",
    "build": "turbo build",
    "test": "turbo test",
    "lint": "turbo lint",
    "db:generate": "turbo db:generate --filter=@smart-attendance/db",
    "db:migrate": "turbo db:migrate --filter=@smart-attendance/db",
    "db:seed": "turbo db:seed --filter=@smart-attendance/db"
  },
  "devDependencies": {
    "turbo": "^2"
  },
  "packageManager": "pnpm@9.15.0"
}
```

- [ ] **Step 2: Create pnpm-workspace.yaml**

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

- [ ] **Step 3: Create turbo.json**

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "dev": {
      "cache": false,
      "persistent": true
    },
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "test": {
      "dependsOn": ["^build"]
    },
    "lint": {
      "dependsOn": ["^build"]
    },
    "db:generate": {
      "cache": false
    },
    "db:migrate": {
      "cache": false
    },
    "db:seed": {
      "cache": false
    }
  }
}
```

- [ ] **Step 4: Create .gitignore**

```
node_modules/
dist/
.env
.env.local
.turbo/
*.tsbuildinfo
.DS_Store
```

- [ ] **Step 5: Create .env.example**

```env
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/smart_attendance

# Redis
REDIS_URL=redis://localhost:6379

# better-auth
BETTER_AUTH_SECRET=your-secret-key-min-32-chars-long
BETTER_AUTH_URL=http://localhost:3000

# API
API_PORT=3000
NODE_ENV=development
```

- [ ] **Step 6: Create CLAUDE.md**

```markdown
# Smart Attendance

## Tech Stack
- Monorepo: Turborepo + pnpm workspaces
- API: NestJS + Fastify adapter (apps/api)
- Mobile: React Native / Expo (apps/mobile)
- Admin: ReactJS + rsbuild + shadcn/ui (apps/admin)
- Auth: better-auth
- DB: PostgreSQL + Drizzle ORM (packages/db)
- Cache/Queue: Redis 7.2 + BullMQ
- Shared: Zod schemas + types (packages/shared)

## Commands
- `pnpm dev` — start all apps in dev mode
- `pnpm build` — build all apps
- `pnpm test` — run all tests
- `pnpm db:generate` — generate Drizzle migrations
- `pnpm db:migrate` — run migrations
- `pnpm db:seed` — seed database
- `docker-compose up` — start PostgreSQL + Redis + API

## Conventions
- Conventional Commits: feat/fix/docs/chore/refactor
- API response format: `{ data, meta, error }`
- Validation: Zod schemas in packages/shared
- Testing: Vitest, TDD approach
- Git Flow: main ← develop ← feature/* | release/* | hotfix/*
```

- [ ] **Step 7: Install dependencies and commit**

```bash
pnpm install
git add -A
git commit -m "chore: scaffold monorepo with turborepo and pnpm workspaces"
```

---

## Task 2: Shared Package — Enums, Types, Zod Schemas

**Files:**
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/index.ts`, `packages/shared/src/enums.ts`, `packages/shared/src/schemas/auth.schema.ts`, `packages/shared/src/schemas/device.schema.ts`, `packages/shared/src/types/api-response.ts`, `packages/shared/src/types/index.ts`

- [ ] **Step 1: Create packages/shared/package.json**

```json
{
  "name": "@smart-attendance/shared",
  "version": "0.0.1",
  "private": true,
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": {
    "build": "tsc",
    "lint": "tsc --noEmit"
  },
  "dependencies": {
    "zod": "^3.24"
  },
  "devDependencies": {
    "typescript": "^5.7"
  }
}
```

- [ ] **Step 2: Create packages/shared/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "declaration": true,
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create packages/shared/src/enums.ts**

```typescript
export enum UserRole {
  ADMIN = 'admin',
  MANAGER = 'manager',
  EMPLOYEE = 'employee',
}

export enum LocationMethod {
  WIFI_ONLY = 'wifi_only',
  GPS_ONLY = 'gps_only',
  BOTH = 'both',
}

export enum AttendanceStatus {
  ON_TIME = 'on_time',
  LATE = 'late',
  EARLY_LEAVE = 'early_leave',
  ABSENT = 'absent',
}

export enum CheckMethod {
  WIFI = 'wifi',
  GPS = 'gps',
}

export enum LeaveType {
  ANNUAL = 'annual',
  SICK = 'sick',
  PERSONAL = 'personal',
  UNPAID = 'unpaid',
}

export enum LeaveStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export enum SpecialDayType {
  HOLIDAY = 'holiday',
  BRANCH_OFF = 'branch_off',
  EXTRA_WORK = 'extra_work',
}

export enum SpecialDayScope {
  SYSTEM = 'system',
  BRANCH = 'branch',
}

export enum StreakMode {
  CHILL_DAY = 'chill_day',
  ALL_HANDS = 'all_hands',
  BONUS_ROUND = 'bonus_round',
}

export enum NotificationType {
  CHECKIN_REMINDER = 'checkin_reminder',
  CHECKOUT_REMINDER = 'checkout_reminder',
  LATE_ALERT = 'late_alert',
  LEAVE_STATUS = 'leave_status',
  OVERTIME = 'overtime',
  STREAK_MILESTONE = 'streak_milestone',
  REPORT = 'report',
}

export enum NotificationChannel {
  PUSH = 'push',
  IN_APP = 'in_app',
  EMAIL = 'email',
  SLACK = 'slack',
  TELEGRAM = 'telegram',
}

export enum ReportPeriodType {
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
}

export enum ReportFormat {
  XLSX = 'xlsx',
  PDF = 'pdf',
  BOTH = 'both',
}

export enum ReportStatus {
  PENDING = 'pending',
  SUCCESS = 'success',
  FAILED = 'failed',
}

export enum DashboardBreakpoint {
  LG = 'lg',
  MD = 'md',
  SM = 'sm',
}

export enum DevicePlatform {
  IOS = 'ios',
  ANDROID = 'android',
}
```

- [ ] **Step 4: Create packages/shared/src/types/api-response.ts**

```typescript
export interface ApiResponse<T> {
  data: T;
  meta?: {
    total?: number;
    cursor?: string;
    hasMore?: boolean;
  };
  error?: null;
}

export interface ApiError {
  data: null;
  meta?: null;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export type ApiResult<T> = ApiResponse<T> | ApiError;
```

- [ ] **Step 5: Create packages/shared/src/types/index.ts**

```typescript
export * from './api-response';
```

- [ ] **Step 6: Create packages/shared/src/schemas/auth.schema.ts**

```typescript
import { z } from 'zod';
import { UserRole } from '../enums';

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(100),
  name: z.string().min(1).max(255),
  employeeCode: z.string().min(1).max(50).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
```

- [ ] **Step 7: Create packages/shared/src/schemas/device.schema.ts**

```typescript
import { z } from 'zod';
import { DevicePlatform } from '../enums';

export const bindDeviceSchema = z.object({
  deviceFingerprint: z.string().min(1).max(500),
  deviceName: z.string().min(1).max(255),
  platform: z.nativeEnum(DevicePlatform),
});

export type BindDeviceInput = z.infer<typeof bindDeviceSchema>;
```

- [ ] **Step 8: Create packages/shared/src/index.ts**

```typescript
export * from './enums';
export * from './types';
export * from './schemas/auth.schema';
export * from './schemas/device.schema';
```

- [ ] **Step 9: Install and commit**

```bash
cd packages/shared && pnpm install
cd ../..
git add packages/shared/
git commit -m "feat: add shared package with enums, types, and zod schemas"
```

---

## Task 3: Database Package — Connection & Drizzle Config

**Files:**
- Create: `packages/db/package.json`, `packages/db/tsconfig.json`, `packages/db/drizzle.config.ts`, `packages/db/src/connection.ts`, `packages/db/src/index.ts`

- [ ] **Step 1: Create packages/db/package.json**

```json
{
  "name": "@smart-attendance/db",
  "version": "0.0.1",
  "private": true,
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": {
    "build": "tsc",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate",
    "db:seed": "tsx src/seed.ts",
    "db:studio": "drizzle-kit studio"
  },
  "dependencies": {
    "drizzle-orm": "^0.38",
    "postgres": "^3.4",
    "@smart-attendance/shared": "workspace:*"
  },
  "devDependencies": {
    "drizzle-kit": "^0.30",
    "tsx": "^4",
    "typescript": "^5.7",
    "dotenv": "^16"
  }
}
```

- [ ] **Step 2: Create packages/db/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "declaration": true,
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create packages/db/drizzle.config.ts**

```typescript
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
```

- [ ] **Step 4: Create packages/db/src/connection.ts**

```typescript
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export function createDb(databaseUrl: string) {
  const client = postgres(databaseUrl);
  return drizzle(client, { schema });
}

export type Database = ReturnType<typeof createDb>;
```

- [ ] **Step 5: Create packages/db/src/index.ts**

```typescript
export { createDb, type Database } from './connection';
export * from './schema';
```

- [ ] **Step 6: Install and commit**

```bash
cd packages/db && pnpm install
cd ../..
git add packages/db/package.json packages/db/tsconfig.json packages/db/drizzle.config.ts packages/db/src/connection.ts packages/db/src/index.ts
git commit -m "feat: add db package with drizzle config and connection"
```

---

## Task 4: Database Schema — Auth Tables (better-auth compatible)

**Files:**
- Create: `packages/db/src/schema/auth.ts`, `packages/db/src/schema/index.ts`

**Note:** better-auth expects specific table/column names. We extend the `user` table with custom fields. Refer to better-auth Drizzle adapter docs for exact column requirements.

- [ ] **Step 1: Create packages/db/src/schema/auth.ts**

```typescript
import {
  pgTable,
  text,
  timestamp,
  boolean,
  pgEnum,
  integer,
} from 'drizzle-orm/pg-core';
import { UserRole } from '@smart-attendance/shared';

export const userRoleEnum = pgEnum('user_role', [
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.EMPLOYEE,
]);

// better-auth compatible user table with custom extensions
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  // Custom extensions
  role: userRoleEnum('role').notNull().default(UserRole.EMPLOYEE),
  branchId: text('branch_id'),
  employeeCode: text('employee_code'),
  status: text('status').notNull().default('active'),
});

// better-auth session table
export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

// better-auth account table
export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// better-auth verification table
export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
```

- [ ] **Step 2: Create packages/db/src/schema/index.ts** (initial — will grow)

```typescript
export * from './auth';
```

- [ ] **Step 3: Commit**

```bash
git add packages/db/src/schema/
git commit -m "feat: add better-auth compatible schema with user extensions"
```

---

## Task 5: Database Schema — Application Tables

**Files:**
- Create: `packages/db/src/schema/branch.ts`, `packages/db/src/schema/device.ts`, `packages/db/src/schema/attendance.ts`, `packages/db/src/schema/leave.ts`, `packages/db/src/schema/special-day.ts`, `packages/db/src/schema/notification.ts`, `packages/db/src/schema/report.ts`, `packages/db/src/schema/dashboard.ts`, `packages/db/src/schema/leaderboard.ts`
- Modify: `packages/db/src/schema/index.ts`

- [ ] **Step 1: Create packages/db/src/schema/branch.ts**

```typescript
import {
  pgTable,
  text,
  timestamp,
  real,
  jsonb,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { LocationMethod } from '@smart-attendance/shared';

export const locationMethodEnum = pgEnum('location_method', [
  LocationMethod.WIFI_ONLY,
  LocationMethod.GPS_ONLY,
  LocationMethod.BOTH,
]);

// Work schedule type: { monday: { check_in: "08:00", check_out: "17:00" } | null, ... }
export type DaySchedule = { check_in: string; check_out: string } | null;
export type WorkSchedule = Record<string, DaySchedule>;

export const branches = pgTable('branches', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  address: text('address'),
  latitude: real('latitude'),
  longitude: real('longitude'),
  geofenceRadius: real('geofence_radius').default(100), // meters
  locationMethod: locationMethodEnum('location_method')
    .notNull()
    .default(LocationMethod.WIFI_ONLY),
  workSchedule: jsonb('work_schedule').$type<WorkSchedule>().notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const branchWifiConfigs = pgTable('branch_wifi_configs', {
  id: text('id').primaryKey(),
  branchId: text('branch_id')
    .notNull()
    .references(() => branches.id, { onDelete: 'cascade' }),
  ssid: text('ssid').notNull(),
  bssid: text('bssid'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
```

- [ ] **Step 2: Create packages/db/src/schema/device.ts**

```typescript
import {
  pgTable,
  text,
  timestamp,
  boolean,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { DevicePlatform } from '@smart-attendance/shared';

export const devicePlatformEnum = pgEnum('device_platform', [
  DevicePlatform.IOS,
  DevicePlatform.ANDROID,
]);

export const devices = pgTable(
  'devices',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    deviceFingerprint: text('device_fingerprint').notNull(),
    deviceName: text('device_name').notNull(),
    platform: devicePlatformEnum('platform').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    boundAt: timestamp('bound_at').notNull().defaultNow(),
    lastChangeAt: timestamp('last_change_at').notNull().defaultNow(),
  },
  (table) => [index('devices_user_id_idx').on(table.userId)],
);
```

- [ ] **Step 3: Create packages/db/src/schema/attendance.ts**

```typescript
import {
  pgTable,
  text,
  timestamp,
  boolean,
  real,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { branches } from './branch';
import { AttendanceStatus, CheckMethod } from '@smart-attendance/shared';

export const attendanceStatusEnum = pgEnum('attendance_status', [
  AttendanceStatus.ON_TIME,
  AttendanceStatus.LATE,
  AttendanceStatus.EARLY_LEAVE,
  AttendanceStatus.ABSENT,
]);

export const checkMethodEnum = pgEnum('check_method', [
  CheckMethod.WIFI,
  CheckMethod.GPS,
]);

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    branchId: text('branch_id')
      .notNull()
      .references(() => branches.id),
    checkInAt: timestamp('check_in_at').notNull(),
    checkOutAt: timestamp('check_out_at'),
    checkInMethod: checkMethodEnum('check_in_method').notNull(),
    checkOutMethod: checkMethodEnum('check_out_method'),
    status: attendanceStatusEnum('status').notNull(),
    isManual: boolean('is_manual').notNull().default(false),
    manualReason: text('manual_reason'),
    deviceFingerprint: text('device_fingerprint'),
    wifiSsid: text('wifi_ssid'),
    latitude: real('latitude'),
    longitude: real('longitude'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('attendance_user_checkin_idx').on(table.userId, table.checkInAt),
    index('attendance_branch_checkin_idx').on(table.branchId, table.checkInAt),
    index('attendance_checkin_idx').on(table.checkInAt),
  ],
);
```

- [ ] **Step 4: Create packages/db/src/schema/leave.ts**

```typescript
import {
  pgTable,
  text,
  timestamp,
  date,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { LeaveType, LeaveStatus } from '@smart-attendance/shared';

export const leaveTypeEnum = pgEnum('leave_type', [
  LeaveType.ANNUAL,
  LeaveType.SICK,
  LeaveType.PERSONAL,
  LeaveType.UNPAID,
]);

export const leaveStatusEnum = pgEnum('leave_status', [
  LeaveStatus.PENDING,
  LeaveStatus.APPROVED,
  LeaveStatus.REJECTED,
]);

export const leaveRequests = pgTable(
  'leave_requests',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: leaveTypeEnum('type').notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    reason: text('reason'),
    status: leaveStatusEnum('status').notNull().default(LeaveStatus.PENDING),
    approvedBy: text('approved_by').references(() => user.id),
    approvedAt: timestamp('approved_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('leave_user_status_idx').on(table.userId, table.status),
  ],
);
```

- [ ] **Step 5: Create packages/db/src/schema/special-day.ts**

```typescript
import {
  pgTable,
  text,
  timestamp,
  date,
  jsonb,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { branches } from './branch';
import {
  SpecialDayType,
  SpecialDayScope,
  StreakMode,
} from '@smart-attendance/shared';
import type { DaySchedule } from './branch';

export const specialDayTypeEnum = pgEnum('special_day_type', [
  SpecialDayType.HOLIDAY,
  SpecialDayType.BRANCH_OFF,
  SpecialDayType.EXTRA_WORK,
]);

export const specialDayScopeEnum = pgEnum('special_day_scope', [
  SpecialDayScope.SYSTEM,
  SpecialDayScope.BRANCH,
]);

export const streakModeEnum = pgEnum('streak_mode', [
  StreakMode.CHILL_DAY,
  StreakMode.ALL_HANDS,
  StreakMode.BONUS_ROUND,
]);

export type CustomLocation = {
  wifiConfigs?: { ssid: string; bssid?: string }[];
  latitude?: number;
  longitude?: number;
  geofenceRadius?: number;
  locationMethod?: string;
};

export const specialDays = pgTable(
  'special_days',
  {
    id: text('id').primaryKey(),
    type: specialDayTypeEnum('type').notNull(),
    scope: specialDayScopeEnum('scope').notNull(),
    branchId: text('branch_id').references(() => branches.id),
    date: date('date').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    streakMode: streakModeEnum('streak_mode'),
    customSchedule: jsonb('custom_schedule').$type<DaySchedule>(),
    customLocation: jsonb('custom_location').$type<CustomLocation>(),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('special_days_date_scope_idx').on(table.date, table.scope),
  ],
);
```

- [ ] **Step 6: Create packages/db/src/schema/notification.ts**

```typescript
import {
  pgTable,
  text,
  timestamp,
  boolean,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import {
  NotificationType,
  NotificationChannel,
} from '@smart-attendance/shared';

export const notificationTypeEnum = pgEnum('notification_type', [
  NotificationType.CHECKIN_REMINDER,
  NotificationType.CHECKOUT_REMINDER,
  NotificationType.LATE_ALERT,
  NotificationType.LEAVE_STATUS,
  NotificationType.OVERTIME,
  NotificationType.STREAK_MILESTONE,
  NotificationType.REPORT,
]);

export const notificationChannelEnum = pgEnum('notification_channel', [
  NotificationChannel.PUSH,
  NotificationChannel.IN_APP,
  NotificationChannel.EMAIL,
  NotificationChannel.SLACK,
  NotificationChannel.TELEGRAM,
]);

export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  body: text('body').notNull(),
  type: notificationTypeEnum('type').notNull(),
  channel: notificationChannelEnum('channel').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  readAt: timestamp('read_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const notificationPreferences = pgTable('notification_preferences', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  notificationType: notificationTypeEnum('notification_type').notNull(),
  pushEnabled: boolean('push_enabled').notNull().default(true),
  inAppEnabled: boolean('in_app_enabled').notNull().default(true),
  emailEnabled: boolean('email_enabled').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
```

- [ ] **Step 7: Create packages/db/src/schema/report.ts**

```typescript
import {
  pgTable,
  text,
  timestamp,
  boolean,
  jsonb,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { branches } from './branch';
import {
  ReportPeriodType,
  ReportFormat,
  ReportStatus,
} from '@smart-attendance/shared';

export const reportPeriodTypeEnum = pgEnum('report_period_type', [
  ReportPeriodType.WEEKLY,
  ReportPeriodType.MONTHLY,
  ReportPeriodType.QUARTERLY,
  ReportPeriodType.YEARLY,
]);

export const reportFormatEnum = pgEnum('report_format', [
  ReportFormat.XLSX,
  ReportFormat.PDF,
  ReportFormat.BOTH,
]);

export const reportStatusEnum = pgEnum('report_status', [
  ReportStatus.PENDING,
  ReportStatus.SUCCESS,
  ReportStatus.FAILED,
]);

export type CutoffConfig = {
  day?: number | 'last';
  day_of_week?: string;
  time: string;
};

export const reportSchedules = pgTable('report_schedules', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  periodType: reportPeriodTypeEnum('period_type').notNull(),
  cutoffConfig: jsonb('cutoff_config').$type<CutoffConfig>().notNull(),
  cronExpression: text('cron_expression').notNull(),
  format: reportFormatEnum('format').notNull(),
  recipients: jsonb('recipients').$type<string[]>().notNull(),
  branchId: text('branch_id').references(() => branches.id),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: text('created_by')
    .notNull()
    .references(() => user.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const reportHistory = pgTable('report_history', {
  id: text('id').primaryKey(),
  scheduleId: text('schedule_id').references(() => reportSchedules.id),
  periodStart: timestamp('period_start').notNull(),
  periodEnd: timestamp('period_end').notNull(),
  generatedAt: timestamp('generated_at').notNull().defaultNow(),
  fileUrl: text('file_url'),
  status: reportStatusEnum('status').notNull().default(ReportStatus.PENDING),
  sentTo: jsonb('sent_to').$type<string[]>(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
```

- [ ] **Step 8: Create packages/db/src/schema/dashboard.ts**

```typescript
import {
  pgTable,
  text,
  timestamp,
  jsonb,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { DashboardBreakpoint } from '@smart-attendance/shared';

export const dashboardBreakpointEnum = pgEnum('dashboard_breakpoint', [
  DashboardBreakpoint.LG,
  DashboardBreakpoint.MD,
  DashboardBreakpoint.SM,
]);

export const dashboardLayouts = pgTable('dashboard_layouts', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  layoutData: jsonb('layout_data').notNull(),
  breakpoint: dashboardBreakpointEnum('breakpoint').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
```

- [ ] **Step 9: Create packages/db/src/schema/leaderboard.ts**

```typescript
import {
  pgTable,
  text,
  timestamp,
  jsonb,
  real,
  index,
} from 'drizzle-orm/pg-core';
import { branches } from './branch';

export type UserRanking = {
  userId: string;
  onTimeStreak: number;
  fullTimeStreak: number;
  score: number;
};

export const leaderboardCache = pgTable(
  'leaderboard_cache',
  {
    id: text('id').primaryKey(),
    branchId: text('branch_id').references(() => branches.id),
    period: text('period').notNull(), // e.g. "2026-W16", "2026-04"
    userRankings: jsonb('user_rankings').$type<UserRanking[]>().notNull(),
    branchScore: real('branch_score'),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('leaderboard_branch_period_idx').on(table.branchId, table.period),
  ],
);
```

- [ ] **Step 10: Update packages/db/src/schema/index.ts**

```typescript
export * from './auth';
export * from './branch';
export * from './device';
export * from './attendance';
export * from './leave';
export * from './special-day';
export * from './notification';
export * from './report';
export * from './dashboard';
export * from './leaderboard';
```

- [ ] **Step 11: Commit**

```bash
git add packages/db/src/schema/
git commit -m "feat: add all application database schemas with indexes"
```

---

## Task 6: Database Migration & Seed

**Files:**
- Create: `packages/db/src/seed.ts`
- Generated: `packages/db/drizzle/` (migrations)

- [ ] **Step 1: Generate migration**

```bash
cp .env.example .env  # Fill in real DATABASE_URL if needed
cd packages/db
pnpm db:generate
```

Expected: Migration files created in `packages/db/drizzle/`

- [ ] **Step 2: Start database (if not running)**

```bash
cd ../..
docker-compose up -d postgres
```

- [ ] **Step 3: Run migration**

```bash
cd packages/db
pnpm db:migrate
```

Expected: Tables created in PostgreSQL

- [ ] **Step 4: Create packages/db/src/seed.ts**

```typescript
import { createDb } from './connection';
import {
  user,
  account,
  branches,
  branchWifiConfigs,
} from './schema';
import 'dotenv/config';

const BRANCH_WORK_SCHEDULE = {
  monday: { check_in: '08:00', check_out: '17:00' },
  tuesday: { check_in: '08:00', check_out: '17:00' },
  wednesday: { check_in: '08:00', check_out: '17:00' },
  thursday: { check_in: '08:00', check_out: '17:00' },
  friday: { check_in: '08:00', check_out: '17:00' },
  saturday: { check_in: '08:00', check_out: '12:00' },
  sunday: null,
};

async function seed() {
  const db = createDb(process.env.DATABASE_URL!);

  console.log('Seeding database...');

  // Create admin user
  const adminId = 'admin-001';
  await db.insert(user).values({
    id: adminId,
    name: 'System Admin',
    email: 'admin@company.com',
    emailVerified: true,
    role: 'admin',
    status: 'active',
  }).onConflictDoNothing();

  // Create admin account (password: admin123456)
  await db.insert(account).values({
    id: 'account-admin-001',
    accountId: adminId,
    providerId: 'credential',
    userId: adminId,
    password: '', // Will be set via better-auth signup
  }).onConflictDoNothing();

  // Create sample branches
  const branchData = [
    { id: 'branch-hq', name: 'HQ - Head Office', address: '123 Main St, District 1, HCMC' },
    { id: 'branch-001', name: 'Chi nhánh Quận 1', address: '456 Le Loi, District 1, HCMC' },
    { id: 'branch-002', name: 'Chi nhánh Quận 3', address: '789 Vo Van Tan, District 3, HCMC' },
    { id: 'branch-003', name: 'Chi nhánh Quận 7', address: '101 Nguyen Van Linh, District 7, HCMC' },
    { id: 'branch-004', name: 'Chi nhánh Thủ Đức', address: '202 Vo Chi Cong, Thu Duc, HCMC' },
  ];

  for (const b of branchData) {
    await db.insert(branches).values({
      ...b,
      latitude: 10.78 + Math.random() * 0.05,
      longitude: 106.68 + Math.random() * 0.05,
      geofenceRadius: 100,
      locationMethod: 'wifi_only',
      workSchedule: BRANCH_WORK_SCHEDULE,
    }).onConflictDoNothing();

    // Add sample WiFi config for each branch
    await db.insert(branchWifiConfigs).values({
      id: `wifi-${b.id}`,
      branchId: b.id,
      ssid: `COMPANY_${b.name.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}`,
      bssid: `00:11:22:33:44:${b.id.slice(-2)}`,
    }).onConflictDoNothing();
  }

  // Create sample managers
  const managers = [
    { id: 'manager-001', name: 'Nguyen Van A', email: 'manager1@company.com', branchId: 'branch-001' },
    { id: 'manager-002', name: 'Tran Thi B', email: 'manager2@company.com', branchId: 'branch-002' },
  ];

  for (const m of managers) {
    await db.insert(user).values({
      ...m,
      emailVerified: true,
      role: 'manager',
      status: 'active',
    }).onConflictDoNothing();
  }

  // Create sample employees
  const employees = [];
  for (let i = 1; i <= 20; i++) {
    const branchId = branchData[i % branchData.length].id;
    employees.push({
      id: `emp-${String(i).padStart(3, '0')}`,
      name: `Employee ${i}`,
      email: `employee${i}@company.com`,
      employeeCode: `EMP${String(i).padStart(4, '0')}`,
      branchId,
    });
  }

  for (const emp of employees) {
    await db.insert(user).values({
      ...emp,
      emailVerified: true,
      role: 'employee',
      status: 'active',
    }).onConflictDoNothing();
  }

  console.log('Seed complete!');
  console.log(`- 1 admin, ${managers.length} managers, ${employees.length} employees`);
  console.log(`- ${branchData.length} branches with WiFi configs`);
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
```

- [ ] **Step 5: Run seed**

```bash
cd packages/db
pnpm db:seed
```

Expected: Seed data created successfully

- [ ] **Step 6: Commit**

```bash
cd ../..
git add packages/db/
git commit -m "feat: add database migrations and seed data"
```

---

## Task 7: NestJS API Bootstrap

**Files:**
- Create: `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/nest-cli.json`, `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/src/app.controller.ts`, `apps/api/src/app.controller.spec.ts`, `apps/api/vitest.config.ts`

- [ ] **Step 1: Create apps/api/package.json**

```json
{
  "name": "@smart-attendance/api",
  "version": "0.0.1",
  "private": true,
  "scripts": {
    "dev": "nest start --watch",
    "build": "nest build",
    "start": "node dist/main",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "vitest run --config vitest.e2e.config.ts"
  },
  "dependencies": {
    "@nestjs/common": "^11",
    "@nestjs/core": "^11",
    "@nestjs/platform-fastify": "^11",
    "@smart-attendance/db": "workspace:*",
    "@smart-attendance/shared": "workspace:*",
    "better-auth": "^1",
    "reflect-metadata": "^0.2",
    "rxjs": "^7"
  },
  "devDependencies": {
    "@nestjs/cli": "^11",
    "@nestjs/testing": "^11",
    "typescript": "^5.7",
    "vitest": "^3",
    "@vitest/coverage-v8": "^3"
  }
}
```

- [ ] **Step 2: Create apps/api/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "moduleResolution": "node",
    "declaration": true,
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "baseUrl": "."
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create apps/api/nest-cli.json**

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": {
    "deleteOutDir": true
  }
}
```

- [ ] **Step 4: Create apps/api/vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
  },
});
```

- [ ] **Step 5: Create apps/api/src/main.ts**

```typescript
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
  );

  app.enableCors({
    origin: true,
    credentials: true,
  });

  const port = process.env.API_PORT || 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`API running on http://localhost:${port}`);
}

bootstrap();
```

- [ ] **Step 6: Create apps/api/src/app.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';

@Module({
  controllers: [AppController],
})
export class AppModule {}
```

- [ ] **Step 7: Write the failing test — apps/api/src/app.controller.spec.ts**

```typescript
import { Test } from '@nestjs/testing';
import { AppController } from './app.controller';

describe('AppController', () => {
  let controller: AppController;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [AppController],
    }).compile();

    controller = module.get(AppController);
  });

  it('should return health status', () => {
    const result = controller.health();
    expect(result).toEqual({
      status: 'ok',
      service: 'smart-attendance-api',
    });
  });
});
```

- [ ] **Step 8: Run test to verify it fails**

```bash
cd apps/api && pnpm test
```

Expected: FAIL — AppController not found or health() not defined

- [ ] **Step 9: Implement apps/api/src/app.controller.ts**

```typescript
import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'smart-attendance-api',
    };
  }
}
```

- [ ] **Step 10: Run test to verify it passes**

```bash
cd apps/api && pnpm test
```

Expected: PASS

- [ ] **Step 11: Install dependencies and commit**

```bash
cd ../..
pnpm install
git add apps/api/
git commit -m "feat: bootstrap NestJS API with Fastify adapter and health endpoint"
```

---

## Task 8: Database Module for NestJS

**Files:**
- Create: `apps/api/src/database/database.module.ts`, `apps/api/src/database/database.providers.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create apps/api/src/database/database.providers.ts**

```typescript
import { createDb } from '@smart-attendance/db';

export const DATABASE_TOKEN = 'DATABASE_CONNECTION';

export const databaseProviders = [
  {
    provide: DATABASE_TOKEN,
    useFactory: () => {
      const url = process.env.DATABASE_URL;
      if (!url) throw new Error('DATABASE_URL is not set');
      return createDb(url);
    },
  },
];
```

- [ ] **Step 2: Create apps/api/src/database/database.module.ts**

```typescript
import { Global, Module } from '@nestjs/common';
import { databaseProviders, DATABASE_TOKEN } from './database.providers';

@Global()
@Module({
  providers: databaseProviders,
  exports: [DATABASE_TOKEN],
})
export class DatabaseModule {}
```

- [ ] **Step 3: Update apps/api/src/app.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { DatabaseModule } from './database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [AppController],
})
export class AppModule {}
```

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/database/ apps/api/src/app.module.ts
git commit -m "feat: add global database module with Drizzle connection"
```

---

## Task 9: Common — Response format, Exception filter, Decorators

**Files:**
- Create: `apps/api/src/common/filters/http-exception.filter.ts`, `apps/api/src/common/decorators/current-user.decorator.ts`
- Modify: `apps/api/src/main.ts`

- [ ] **Step 1: Create apps/api/src/common/filters/http-exception.filter.ts**

```typescript
import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let code = 'INTERNAL_ERROR';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === 'string') {
        message = response;
      } else if (typeof response === 'object' && response !== null) {
        message = (response as any).message || message;
        code = (response as any).code || code;
      }
    }

    reply.status(status).send({
      data: null,
      meta: null,
      error: {
        code,
        message,
      },
    });
  }
}
```

- [ ] **Step 2: Create apps/api/src/common/decorators/current-user.decorator.ts**

```typescript
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
```

- [ ] **Step 3: Update apps/api/src/main.ts to use global filter**

```typescript
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
  );

  app.enableCors({
    origin: true,
    credentials: true,
  });

  app.useGlobalFilters(new GlobalExceptionFilter());

  const port = process.env.API_PORT || 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`API running on http://localhost:${port}`);
}

bootstrap();
```

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/common/ apps/api/src/main.ts
git commit -m "feat: add global exception filter and current-user decorator"
```

---

## Task 10: Auth Module — better-auth Integration

**Files:**
- Create: `apps/api/src/auth/better-auth.ts`, `apps/api/src/auth/auth.module.ts`, `apps/api/src/auth/auth.service.ts`, `apps/api/src/auth/auth.controller.ts`, `apps/api/src/auth/auth.controller.spec.ts`, `apps/api/src/auth/dto/register.dto.ts`, `apps/api/src/auth/dto/login.dto.ts`, `apps/api/src/common/guards/auth.guard.ts`, `apps/api/src/common/guards/auth.guard.spec.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create apps/api/src/auth/better-auth.ts**

better-auth instance — configured with Drizzle adapter and credential provider.

```typescript
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createDb } from '@smart-attendance/db';

let authInstance: ReturnType<typeof betterAuth> | null = null;

export function createAuth(databaseUrl: string, secret: string, baseURL: string) {
  if (authInstance) return authInstance;

  const db = createDb(databaseUrl);

  authInstance = betterAuth({
    database: drizzleAdapter(db, { provider: 'pg' }),
    secret,
    baseURL,
    emailAndPassword: {
      enabled: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // 1 day
    },
    user: {
      additionalFields: {
        role: { type: 'string', defaultValue: 'employee' },
        branchId: { type: 'string', required: false },
        employeeCode: { type: 'string', required: false },
        status: { type: 'string', defaultValue: 'active' },
      },
    },
  });

  return authInstance;
}

export function getAuth() {
  if (!authInstance) throw new Error('Auth not initialized');
  return authInstance;
}
```

- [ ] **Step 2: Create apps/api/src/auth/auth.service.ts**

```typescript
import { Injectable, OnModuleInit } from '@nestjs/common';
import { createAuth, getAuth } from './better-auth';

@Injectable()
export class AuthService implements OnModuleInit {
  private auth!: ReturnType<typeof getAuth>;

  onModuleInit() {
    this.auth = createAuth(
      process.env.DATABASE_URL!,
      process.env.BETTER_AUTH_SECRET!,
      process.env.BETTER_AUTH_URL!,
    );
  }

  getAuthInstance() {
    return this.auth;
  }

  async handleAuthRequest(request: Request): Promise<Response> {
    return this.auth.handler(request);
  }
}
```

- [ ] **Step 3: Create apps/api/src/auth/auth.controller.ts**

better-auth handles all auth routes via its handler. We proxy all `/api/auth/*` requests to it.

```typescript
import { All, Controller, Req, Res } from '@nestjs/common';
import { FastifyRequest, FastifyReply } from 'fastify';
import { AuthService } from './auth.service';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @All('*')
  async handleAuth(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    // Convert Fastify request to Web Request for better-auth
    const url = `${process.env.BETTER_AUTH_URL}${req.url}`;
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value) headers.set(key, Array.isArray(value) ? value[0] : value);
    }

    const webRequest = new Request(url, {
      method: req.method,
      headers,
      body: req.method !== 'GET' && req.method !== 'HEAD'
        ? JSON.stringify(req.body)
        : undefined,
    });

    const response = await this.authService.handleAuthRequest(webRequest);

    // Convert Web Response back to Fastify
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    const body = await response.json().catch(() => null);
    reply.status(response.status).headers(responseHeaders).send(body);
  }
}
```

- [ ] **Step 4: Create apps/api/src/common/guards/auth.guard.ts**

```typescript
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from '../../auth/auth.service';

export const IS_PUBLIC_KEY = 'isPublic';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const auth = this.authService.getAuthInstance();

    // Extract session from cookie/header
    const headers = new Headers();
    for (const [key, value] of Object.entries(request.headers)) {
      if (value) headers.set(key, Array.isArray(value) ? value[0] : value);
    }

    const session = await auth.api.getSession({ headers });

    if (!session) {
      throw new UnauthorizedException('Not authenticated');
    }

    request.user = session.user;
    request.session = session.session;
    return true;
  }
}
```

- [ ] **Step 5: Write the failing test — apps/api/src/common/guards/auth.guard.spec.ts**

```typescript
import { Test } from '@nestjs/testing';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard, IS_PUBLIC_KEY } from './auth.guard';
import { AuthService } from '../../auth/auth.service';

describe('AuthGuard', () => {
  let guard: AuthGuard;
  let authService: { getAuthInstance: ReturnType<typeof vi.fn> };
  let reflector: Reflector;

  beforeEach(async () => {
    authService = {
      getAuthInstance: vi.fn(),
    };

    const module = await Test.createTestingModule({
      providers: [
        AuthGuard,
        { provide: AuthService, useValue: authService },
        Reflector,
      ],
    }).compile();

    guard = module.get(AuthGuard);
    reflector = module.get(Reflector);
  });

  function createMockContext(headers: Record<string, string> = {}): ExecutionContext {
    const request = { headers, user: null, session: null };
    return {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
  }

  it('should allow access for public routes', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    const context = createMockContext();
    expect(await guard.canActivate(context)).toBe(true);
  });

  it('should throw UnauthorizedException when no session', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    authService.getAuthInstance.mockReturnValue({
      api: { getSession: vi.fn().mockResolvedValue(null) },
    });

    const context = createMockContext({ cookie: 'invalid' });
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should set user on request when session is valid', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const mockUser = { id: 'user-1', role: 'employee' };
    const mockSession = { id: 'session-1' };
    authService.getAuthInstance.mockReturnValue({
      api: {
        getSession: vi.fn().mockResolvedValue({
          user: mockUser,
          session: mockSession,
        }),
      },
    });

    const context = createMockContext({ cookie: 'valid-session' });
    const request = context.switchToHttp().getRequest();

    expect(await guard.canActivate(context)).toBe(true);
    expect(request.user).toEqual(mockUser);
    expect(request.session).toEqual(mockSession);
  });
});
```

- [ ] **Step 6: Run test to verify it passes**

```bash
cd apps/api && pnpm test
```

Expected: All AuthGuard tests PASS

- [ ] **Step 7: Create apps/api/src/auth/auth.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from '../common/guards/auth.guard';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
  exports: [AuthService],
})
export class AuthModule {}
```

- [ ] **Step 8: Update apps/api/src/app.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [AppController],
})
export class AppModule {}
```

- [ ] **Step 9: Mark health endpoint as public**

Update `apps/api/src/app.controller.ts`:

```typescript
import { Controller, Get } from '@nestjs/common';
import { SetMetadata } from '@nestjs/common';
import { IS_PUBLIC_KEY } from './common/guards/auth.guard';

const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

@Controller()
export class AppController {
  @Public()
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'smart-attendance-api',
    };
  }
}
```

- [ ] **Step 10: Run all tests**

```bash
cd apps/api && pnpm test
```

Expected: All tests PASS

- [ ] **Step 11: Commit**

```bash
cd ../..
git add apps/api/src/auth/ apps/api/src/common/ apps/api/src/app.module.ts apps/api/src/app.controller.ts
git commit -m "feat: add auth module with better-auth integration and auth guard"
```

---

## Task 11: Device Binding Module

**Files:**
- Create: `apps/api/src/devices/devices.module.ts`, `apps/api/src/devices/devices.service.ts`, `apps/api/src/devices/devices.service.spec.ts`, `apps/api/src/devices/devices.controller.ts`, `apps/api/src/devices/devices.controller.spec.ts`, `apps/api/src/devices/dto/bind-device.dto.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create apps/api/src/devices/dto/bind-device.dto.ts**

```typescript
import { bindDeviceSchema, type BindDeviceInput } from '@smart-attendance/shared';

export { bindDeviceSchema, type BindDeviceInput };
```

- [ ] **Step 2: Write the failing test — apps/api/src/devices/devices.service.spec.ts**

```typescript
import { DevicesService } from './devices.service';
import { HttpException } from '@nestjs/common';

describe('DevicesService', () => {
  let service: DevicesService;
  let mockDb: any;

  const mockUser = { id: 'user-1', role: 'employee' };

  beforeEach(() => {
    mockDb = {
      query: {
        devices: {
          findFirst: vi.fn(),
          findMany: vi.fn(),
        },
      },
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{
            id: 'device-1',
            userId: 'user-1',
            deviceFingerprint: 'fp-123',
            deviceName: 'iPhone 15',
            platform: 'ios',
            isActive: true,
            boundAt: new Date(),
            lastChangeAt: new Date(),
          }]),
        }),
      }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      delete: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    };

    service = new DevicesService(mockDb);
  });

  describe('bindDevice', () => {
    it('should bind device when no existing device', async () => {
      mockDb.query.devices.findFirst.mockResolvedValue(null);

      const result = await service.bindDevice('user-1', {
        deviceFingerprint: 'fp-123',
        deviceName: 'iPhone 15',
        platform: 'ios',
      });

      expect(result).toBeDefined();
      expect(result.deviceFingerprint).toBe('fp-123');
    });

    it('should return existing device if same fingerprint', async () => {
      const existing = {
        id: 'device-1',
        userId: 'user-1',
        deviceFingerprint: 'fp-123',
        isActive: true,
        lastChangeAt: new Date(),
      };
      mockDb.query.devices.findFirst.mockResolvedValue(existing);

      const result = await service.bindDevice('user-1', {
        deviceFingerprint: 'fp-123',
        deviceName: 'iPhone 15',
        platform: 'ios',
      });

      expect(result).toEqual(existing);
    });

    it('should throw when cooldown is active (< 3 days)', async () => {
      const existing = {
        id: 'device-1',
        userId: 'user-1',
        deviceFingerprint: 'fp-old',
        isActive: true,
        lastChangeAt: new Date(), // just now — cooldown active
      };
      mockDb.query.devices.findFirst.mockResolvedValue(existing);

      await expect(
        service.bindDevice('user-1', {
          deviceFingerprint: 'fp-new',
          deviceName: 'New Phone',
          platform: 'android',
        }),
      ).rejects.toThrow('Device change cooldown active');
    });
  });

  describe('unbindDevice', () => {
    it('should deactivate the device', async () => {
      mockDb.query.devices.findFirst.mockResolvedValue({
        id: 'device-1',
        userId: 'user-1',
        isActive: true,
      });

      await service.unbindDevice('device-1', 'user-1');
      expect(mockDb.update).toHaveBeenCalled();
    });
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

```bash
cd apps/api && pnpm test -- --grep "DevicesService"
```

Expected: FAIL — DevicesService not found

- [ ] **Step 4: Implement apps/api/src/devices/devices.service.ts**

```typescript
import { Inject, Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { DATABASE_TOKEN } from '../database/database.providers';
import { type Database, devices } from '@smart-attendance/db';

const COOLDOWN_DAYS = 3;

@Injectable()
export class DevicesService {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}

  async bindDevice(
    userId: string,
    input: { deviceFingerprint: string; deviceName: string; platform: 'ios' | 'android' },
  ) {
    // Check if user already has an active device
    const existing = await this.db.query.devices.findFirst({
      where: and(eq(devices.userId, userId), eq(devices.isActive, true)),
    });

    // Same device — return as is
    if (existing && existing.deviceFingerprint === input.deviceFingerprint) {
      return existing;
    }

    // Different device — check cooldown
    if (existing) {
      const cooldownEnd = new Date(existing.lastChangeAt);
      cooldownEnd.setDate(cooldownEnd.getDate() + COOLDOWN_DAYS);

      if (new Date() < cooldownEnd) {
        throw new HttpException(
          {
            code: 'DEVICE_COOLDOWN',
            message: 'Device change cooldown active. Please wait 3 days or contact admin.',
          },
          HttpStatus.CONFLICT,
        );
      }

      // Cooldown passed — deactivate old device
      await this.db
        .update(devices)
        .set({ isActive: false })
        .where(eq(devices.id, existing.id));
    }

    // Bind new device
    const id = `device-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const [device] = await this.db
      .insert(devices)
      .values({
        id,
        userId,
        deviceFingerprint: input.deviceFingerprint,
        deviceName: input.deviceName,
        platform: input.platform,
        isActive: true,
        boundAt: new Date(),
        lastChangeAt: new Date(),
      })
      .returning();

    return device;
  }

  async unbindDevice(deviceId: string, requesterId: string) {
    const device = await this.db.query.devices.findFirst({
      where: and(eq(devices.id, deviceId), eq(devices.isActive, true)),
    });

    if (!device) {
      throw new HttpException('Device not found', HttpStatus.NOT_FOUND);
    }

    await this.db
      .update(devices)
      .set({ isActive: false, lastChangeAt: new Date() })
      .where(eq(devices.id, deviceId));
  }

  async getActiveDevice(userId: string) {
    return this.db.query.devices.findFirst({
      where: and(eq(devices.userId, userId), eq(devices.isActive, true)),
    });
  }

  async getUserDevices(userId: string) {
    return this.db.query.devices.findMany({
      where: eq(devices.userId, userId),
      orderBy: (devices, { desc }) => [desc(devices.boundAt)],
    });
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

```bash
cd apps/api && pnpm test -- --grep "DevicesService"
```

Expected: All DevicesService tests PASS

- [ ] **Step 6: Create apps/api/src/devices/devices.controller.ts**

```typescript
import {
  Controller,
  Post,
  Delete,
  Get,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  HttpException,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { DevicesService } from './devices.service';
import { bindDeviceSchema, type BindDeviceInput } from './dto/bind-device.dto';
import { UserRole } from '@smart-attendance/shared';

@Controller('api/devices')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post('bind')
  async bindDevice(
    @Body() body: BindDeviceInput,
    @CurrentUser() user: any,
  ) {
    const parsed = bindDeviceSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        { code: 'VALIDATION_ERROR', message: parsed.error.message },
        HttpStatus.BAD_REQUEST,
      );
    }

    const device = await this.devicesService.bindDevice(user.id, parsed.data);
    return { data: device, error: null };
  }

  @Delete(':id/unbind')
  @HttpCode(HttpStatus.OK)
  async unbindDevice(
    @Param('id') deviceId: string,
    @CurrentUser() user: any,
  ) {
    // Only admin or device owner can unbind
    if (user.role !== UserRole.ADMIN) {
      const device = await this.devicesService.getActiveDevice(user.id);
      if (!device || device.id !== deviceId) {
        throw new HttpException('Not authorized', HttpStatus.FORBIDDEN);
      }
    }

    await this.devicesService.unbindDevice(deviceId, user.id);
    return { data: { success: true }, error: null };
  }

  @Get('my')
  async getMyDevices(@CurrentUser() user: any) {
    const devicesList = await this.devicesService.getUserDevices(user.id);
    return { data: devicesList, error: null };
  }

  @Get('active')
  async getActiveDevice(@CurrentUser() user: any) {
    const device = await this.devicesService.getActiveDevice(user.id);
    return { data: device, error: null };
  }
}
```

- [ ] **Step 7: Create apps/api/src/devices/devices.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { DevicesService } from './devices.service';
import { DevicesController } from './devices.controller';

@Module({
  controllers: [DevicesController],
  providers: [DevicesService],
  exports: [DevicesService],
})
export class DevicesModule {}
```

- [ ] **Step 8: Update apps/api/src/app.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { DevicesModule } from './devices/devices.module';

@Module({
  imports: [DatabaseModule, AuthModule, DevicesModule],
  controllers: [AppController],
})
export class AppModule {}
```

- [ ] **Step 9: Run all tests**

```bash
cd apps/api && pnpm test
```

Expected: All tests PASS

- [ ] **Step 10: Commit**

```bash
cd ../..
git add apps/api/src/devices/ apps/api/src/app.module.ts
git commit -m "feat: add device binding module with cooldown logic"
```

---

## Task 12: Docker Setup

**Files:**
- Create: `apps/api/Dockerfile`, `docker-compose.yml`

- [ ] **Step 1: Create apps/api/Dockerfile**

```dockerfile
# Stage 1: Build
FROM node:20-alpine AS builder
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json turbo.json ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/

RUN pnpm install --frozen-lockfile

COPY packages/ packages/
COPY apps/api/ apps/api/

RUN pnpm turbo build --filter=@smart-attendance/api

# Stage 2: Production
FROM node:20-alpine
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml /app/pnpm-lock.yaml ./
COPY --from=builder /app/apps/api/package.json apps/api/
COPY --from=builder /app/apps/api/dist apps/api/dist/
COPY --from=builder /app/packages/shared/package.json packages/shared/
COPY --from=builder /app/packages/shared/src packages/shared/src/
COPY --from=builder /app/packages/db/package.json packages/db/
COPY --from=builder /app/packages/db/src packages/db/src/
COPY --from=builder /app/packages/db/drizzle packages/db/drizzle/

RUN pnpm install --frozen-lockfile --prod

EXPOSE 3000

CMD ["node", "apps/api/dist/main.js"]
```

- [ ] **Step 2: Create docker-compose.yml**

```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: smart_attendance
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7.2-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgresql://postgres:postgres@postgres:5432/smart_attendance
      REDIS_URL: redis://redis:6379
      BETTER_AUTH_SECRET: ${BETTER_AUTH_SECRET:-change-me-in-production-min-32-chars}
      BETTER_AUTH_URL: http://localhost:3000
      API_PORT: 3000
      NODE_ENV: production
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy

volumes:
  postgres_data:
  redis_data:
```

- [ ] **Step 3: Test docker-compose starts**

```bash
docker-compose up -d postgres redis
```

Expected: PostgreSQL and Redis containers running

- [ ] **Step 4: Commit**

```bash
git add apps/api/Dockerfile docker-compose.yml
git commit -m "feat: add Docker multi-stage build and docker-compose setup"
```

---

## Task 13: E2E Smoke Test

**Files:**
- Create: `apps/api/vitest.e2e.config.ts`, `apps/api/test/app.e2e-spec.ts`

- [ ] **Step 1: Create apps/api/vitest.e2e.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
  },
});
```

- [ ] **Step 2: Write E2E test — apps/api/test/app.e2e-spec.ts**

```typescript
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';

describe('App E2E', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health should return ok', async () => {
    const result = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.payload)).toEqual({
      status: 'ok',
      service: 'smart-attendance-api',
    });
  });

  it('GET /api/devices/my should return 401 without auth', async () => {
    const result = await app.inject({
      method: 'GET',
      url: '/api/devices/my',
    });

    expect(result.statusCode).toBe(401);
  });
});
```

- [ ] **Step 3: Run E2E tests**

```bash
cd apps/api && pnpm test:e2e
```

Expected: Both tests PASS (health returns 200, devices returns 401)

- [ ] **Step 4: Commit**

```bash
cd ../..
git add apps/api/vitest.e2e.config.ts apps/api/test/
git commit -m "test: add E2E smoke tests for health and auth guard"
```

---

## Task 14: Admin & Mobile App Placeholder Setup

**Files:**
- Create: `apps/admin/package.json`, `apps/mobile/package.json` (minimal placeholders for monorepo)

- [ ] **Step 1: Create apps/admin/package.json**

```json
{
  "name": "@smart-attendance/admin",
  "version": "0.0.1",
  "private": true,
  "scripts": {
    "dev": "echo 'Admin app - setup in Plan 6'",
    "build": "echo 'Admin app - setup in Plan 6'"
  },
  "dependencies": {
    "@smart-attendance/shared": "workspace:*"
  }
}
```

- [ ] **Step 2: Create apps/mobile/package.json**

```json
{
  "name": "@smart-attendance/mobile",
  "version": "0.0.1",
  "private": true,
  "scripts": {
    "dev": "echo 'Mobile app - setup in Plan 7'",
    "build": "echo 'Mobile app - setup in Plan 7'"
  },
  "dependencies": {
    "@smart-attendance/shared": "workspace:*"
  }
}
```

- [ ] **Step 3: Install all workspace dependencies**

```bash
pnpm install
```

- [ ] **Step 4: Verify turbo works**

```bash
pnpm build
```

Expected: All packages build successfully

- [ ] **Step 5: Commit**

```bash
git add apps/admin/package.json apps/mobile/package.json pnpm-lock.yaml
git commit -m "chore: add placeholder packages for admin and mobile apps"
```

---

## Summary

| Task | What it produces | Commits |
|------|------------------|---------|
| 1 | Monorepo scaffolding (Turborepo + pnpm) | 1 |
| 2 | Shared package (enums, types, Zod schemas) | 1 |
| 3 | DB package (Drizzle config, connection) | 1 |
| 4 | Auth schema (better-auth compatible) | 1 |
| 5 | All application table schemas | 1 |
| 6 | Migrations + seed data | 1 |
| 7 | NestJS API bootstrap + health endpoint | 1 |
| 8 | Database module for NestJS | 1 |
| 9 | Exception filter + decorators | 1 |
| 10 | Auth module (better-auth + guard) | 1 |
| 11 | Device binding module (bind/unbind/cooldown) | 1 |
| 12 | Docker (multi-stage build + compose) | 1 |
| 13 | E2E smoke tests | 1 |
| 14 | Admin + Mobile placeholders | 1 |

**Total: 14 tasks, ~14 commits**

After completing this plan, the system will have:
- Working monorepo with shared packages
- PostgreSQL database with all tables + seed data
- NestJS API with authentication and device binding
- Docker Compose for one-command deployment
- Health check, auth guard, and E2E tests
