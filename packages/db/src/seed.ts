import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(__dirname, '../../../.env') });

import { eq } from 'drizzle-orm';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createDb } from './connection';
import {
  user,
  branches,
  branchWifiConfigs,
  attendanceRecords,
  leaveRequests,
  specialDays,
  session,
  account,
  verification,
} from './schema';
import {
  AttendanceStatus,
  CheckMethod,
  LeaveType,
  LeaveStatus,
  LocationMethod,
  SpecialDayType,
  SpecialDayScope,
  StreakMode,
  UserRole,
} from '@smart-attendance/shared';

// ─── Defaults ──────────────────────────────────────────────────────────────────

const DEFAULT_PASSWORD = 'Password123!';

const BRANCH_WORK_SCHEDULE = {
  monday: { check_in: '08:00', check_out: '17:00' },
  tuesday: { check_in: '08:00', check_out: '17:00' },
  wednesday: { check_in: '08:00', check_out: '17:00' },
  thursday: { check_in: '08:00', check_out: '17:00' },
  friday: { check_in: '08:00', check_out: '17:00' },
  saturday: { check_in: '08:00', check_out: '12:00' },
  sunday: null,
};

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

function dateStr(n: number): string {
  return daysAgo(n).toISOString().split('T')[0];
}

// ─── Main ──────────────────────────────────────────────────────────────────────

async function seed() {
  const db = createDb(process.env.DATABASE_URL!);

  // Build a local better-auth instance so we can use signUpEmail (which
  // hashes the password with scrypt and creates the account record for us).
  const auth = betterAuth({
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: { user, session, account, verification },
    }),
    baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:3000',
    secret: process.env.BETTER_AUTH_SECRET || 'seed-only-secret-min-32-chars-long',
    emailAndPassword: { enabled: true },
    user: {
      additionalFields: {
        role: { type: 'string', required: false },
        branchId: { type: 'string', required: false },
        employeeCode: { type: 'string', required: false },
        status: { type: 'string', required: false },
      },
    },
  });

  /**
   * Create (or update) a user with a password via better-auth's scrypt hasher,
   * then patch the user row with role/branchId/employeeCode/status.
   */
  async function upsertUserWithPassword(profile: {
    email: string;
    name: string;
    password: string;
    role: UserRole;
    branchId?: string;
    employeeCode?: string;
  }): Promise<string> {
    const existing = await db.query.user.findFirst({
      where: eq(user.email, profile.email),
    });

    let userId: string;
    if (existing) {
      userId = existing.id;
    } else {
      const signUpResult = await auth.api.signUpEmail({
        body: {
          email: profile.email,
          password: profile.password,
          name: profile.name,
        },
      });
      const raw = signUpResult as unknown as { user?: { id: string }; id?: string };
      userId = raw.user?.id ?? raw.id ?? '';
      if (!userId) {
        throw new Error(`signUpEmail returned no user id for ${profile.email}`);
      }
    }

    await db
      .update(user)
      .set({
        role: profile.role,
        branchId: profile.branchId ?? null,
        employeeCode: profile.employeeCode ?? null,
        status: 'active',
        emailVerified: true,
      })
      .where(eq(user.id, userId));

    return userId;
  }

  console.log('Seeding database...');

  // Admin
  const adminId = await upsertUserWithPassword({
    email: 'admin@company.com',
    name: 'System Admin',
    password: DEFAULT_PASSWORD,
    role: UserRole.ADMIN,
  });

  // Branches
  const branchData = [
    { id: 'branch-hq', name: 'HQ - Head Office', address: '123 Main St, District 1, HCMC' },
    { id: 'branch-001', name: 'Chi nhánh Quận 1', address: '456 Le Loi, District 1, HCMC' },
    { id: 'branch-002', name: 'Chi nhánh Quận 3', address: '789 Vo Van Tan, District 3, HCMC' },
    { id: 'branch-003', name: 'Chi nhánh Quận 7', address: '101 Nguyen Van Linh, District 7, HCMC' },
    { id: 'branch-004', name: 'Chi nhánh Thủ Đức', address: '202 Vo Chi Cong, Thu Duc, HCMC' },
    { id: 'branch-005', name: 'Chi nhánh Bình Thạnh', address: '303 Xo Viet Nghe Tinh, Binh Thanh, HCMC' },
    { id: 'branch-006', name: 'Chi nhánh Gò Vấp', address: '404 Nguyen Oanh, Go Vap, HCMC' },
    { id: 'branch-007', name: 'Chi nhánh Tân Bình', address: '505 Hoang Van Thu, Tan Binh, HCMC' },
    { id: 'branch-008', name: 'Chi nhánh Hà Nội', address: '606 Tran Hung Dao, Hoan Kiem, Hanoi' },
    { id: 'branch-009', name: 'Chi nhánh Đà Nẵng', address: '707 Bach Dang, Hai Chau, Da Nang' },
  ];

  for (const b of branchData) {
    await db
      .insert(branches)
      .values({
        ...b,
        latitude: 10.78 + Math.random() * 0.05,
        longitude: 106.68 + Math.random() * 0.05,
        geofenceRadius: 100,
        locationMethod: LocationMethod.WIFI_ONLY,
        workSchedule: BRANCH_WORK_SCHEDULE,
      })
      .onConflictDoNothing();

    await db
      .insert(branchWifiConfigs)
      .values({
        id: `wifi-${b.id}`,
        branchId: b.id,
        ssid: `COMPANY_${b.name.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}`,
        bssid: `00:11:22:33:44:${b.id.slice(-2).padStart(2, '0')}`,
      })
      .onConflictDoNothing();
  }

  // Managers (one per key branch)
  const managerIds: string[] = [];
  for (const m of [
    { email: 'manager1@company.com', name: 'Nguyen Van A', branchId: 'branch-001' },
    { email: 'manager2@company.com', name: 'Tran Thi B', branchId: 'branch-002' },
    { email: 'manager3@company.com', name: 'Le Van C', branchId: 'branch-003' },
    { email: 'manager4@company.com', name: 'Pham Thi D', branchId: 'branch-004' },
    { email: 'manager5@company.com', name: 'Hoang Van E', branchId: 'branch-hq' },
  ]) {
    const id = await upsertUserWithPassword({
      ...m,
      password: DEFAULT_PASSWORD,
      role: UserRole.MANAGER,
    });
    managerIds.push(id);
  }

  // Employees
  const employees: { id: string; email: string; branchId: string }[] = [];
  for (let i = 1; i <= 50; i++) {
    const branchId = branchData[i % branchData.length].id;
    const email = `employee${i}@company.com`;
    const id = await upsertUserWithPassword({
      email,
      name: `Employee ${i}`,
      password: DEFAULT_PASSWORD,
      role: UserRole.EMPLOYEE,
      branchId,
      employeeCode: `EMP${String(i).padStart(4, '0')}`,
    });
    employees.push({ id, email, branchId });
  }

  // Attendance for the last 7 days (first 10 employees)
  const sampleEmployees = employees.slice(0, 10);
  for (const emp of sampleEmployees) {
    for (let day = 1; day <= 7; day++) {
      const checkInDate = daysAgo(day);
      const dow = checkInDate.getDay();
      if (dow === 0 || dow === 6) continue;

      const isLate = Math.random() < 0.15;
      const checkInHour = isLate ? 9 : 8;
      const checkInMinute = isLate
        ? Math.floor(Math.random() * 59)
        : Math.floor(Math.random() * 10);

      checkInDate.setHours(checkInHour, checkInMinute, 0, 0);
      const checkOutDate = new Date(checkInDate);
      checkOutDate.setHours(17, Math.floor(Math.random() * 30), 0, 0);

      await db
        .insert(attendanceRecords)
        .values({
          id: `att-${emp.id}-day${day}`,
          userId: emp.id,
          branchId: emp.branchId,
          checkInAt: checkInDate,
          checkOutAt: checkOutDate,
          checkInMethod: CheckMethod.WIFI,
          checkOutMethod: CheckMethod.WIFI,
          status: isLate ? AttendanceStatus.LATE : AttendanceStatus.ON_TIME,
          isManual: false,
          wifiSsid: 'COMPANY_BRANCH',
        })
        .onConflictDoNothing();
    }
  }

  // Leave requests
  const leaveData: Array<{
    id: string;
    userId: string;
    type: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
    status: LeaveStatus;
    approvedBy?: string;
  }> = [
    {
      id: 'leave-001',
      userId: employees[0].id,
      type: LeaveType.ANNUAL,
      startDate: dateStr(3),
      endDate: dateStr(3),
      reason: 'Personal appointment',
      status: LeaveStatus.APPROVED,
      approvedBy: managerIds[0],
    },
    {
      id: 'leave-002',
      userId: employees[1].id,
      type: LeaveType.SICK,
      startDate: dateStr(5),
      endDate: dateStr(4),
      reason: 'Flu and fever',
      status: LeaveStatus.APPROVED,
      approvedBy: managerIds[0],
    },
    {
      id: 'leave-003',
      userId: employees[2].id,
      type: LeaveType.PERSONAL,
      startDate: dateStr(1),
      endDate: dateStr(1),
      reason: 'Family event',
      status: LeaveStatus.PENDING,
    },
    {
      id: 'leave-004',
      userId: employees[3].id,
      type: LeaveType.ANNUAL,
      startDate: dateStr(10),
      endDate: dateStr(8),
      reason: 'Vacation',
      status: LeaveStatus.REJECTED,
      approvedBy: managerIds[1],
    },
    {
      id: 'leave-005',
      userId: employees[4].id,
      type: LeaveType.UNPAID,
      startDate: dateStr(2),
      endDate: dateStr(2),
      reason: 'Urgent personal matter',
      status: LeaveStatus.PENDING,
    },
  ];

  for (const leave of leaveData) {
    await db
      .insert(leaveRequests)
      .values({
        ...leave,
        approvedAt: leave.approvedBy ? daysAgo(1) : undefined,
      } as any)
      .onConflictDoNothing();
  }

  // Special days
  await db
    .insert(specialDays)
    .values({
      id: 'special-001',
      type: SpecialDayType.HOLIDAY,
      scope: SpecialDayScope.SYSTEM,
      date: dateStr(-7),
      title: 'Ngày Giải phóng miền Nam 30/4',
      description: 'Nghỉ lễ toàn quốc',
      createdBy: adminId,
    })
    .onConflictDoNothing();

  await db
    .insert(specialDays)
    .values({
      id: 'special-002',
      type: SpecialDayType.EXTRA_WORK,
      scope: SpecialDayScope.BRANCH,
      branchId: 'branch-hq',
      date: dateStr(-14),
      title: 'Sprint Demo Day',
      description: 'Toàn bộ nhân viên HQ làm việc cuối tuần cho demo',
      streakMode: StreakMode.ALL_HANDS,
      createdBy: adminId,
    })
    .onConflictDoNothing();

  console.log('Seed complete!');
  console.log(`- 1 admin, ${managerIds.length} managers, ${employees.length} employees`);
  console.log(`  Default password for all seeded users: ${DEFAULT_PASSWORD}`);
  console.log(`- ${branchData.length} branches with WiFi configs`);
  console.log(`- Attendance records for last 7 days (${sampleEmployees.length} employees)`);
  console.log(`- ${leaveData.length} leave requests`);
  console.log('- 2 special days (1 holiday, 1 extra_work)');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
