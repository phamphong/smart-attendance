import { createDb } from './connection';
import {
  user,
  account,
  branches,
  branchWifiConfigs,
  attendanceRecords,
  leaveRequests,
  specialDays,
} from './schema';
import {
  AttendanceStatus,
  CheckMethod,
  LeaveType,
  LeaveStatus,
  SpecialDayType,
  SpecialDayScope,
  StreakMode,
} from '@smart-attendance/shared';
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

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

function dateStr(n: number): string {
  return daysAgo(n).toISOString().split('T')[0];
}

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

  // Create 10 sample branches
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
      bssid: `00:11:22:33:44:${b.id.slice(-2).padStart(2, '0')}`,
    }).onConflictDoNothing();
  }

  // Create sample managers (one per branch)
  const managers = [
    { id: 'manager-001', name: 'Nguyen Van A', email: 'manager1@company.com', branchId: 'branch-001' },
    { id: 'manager-002', name: 'Tran Thi B', email: 'manager2@company.com', branchId: 'branch-002' },
    { id: 'manager-003', name: 'Le Van C', email: 'manager3@company.com', branchId: 'branch-003' },
    { id: 'manager-004', name: 'Pham Thi D', email: 'manager4@company.com', branchId: 'branch-004' },
    { id: 'manager-005', name: 'Hoang Van E', email: 'manager5@company.com', branchId: 'branch-hq' },
  ];

  for (const m of managers) {
    await db.insert(user).values({
      ...m,
      emailVerified: true,
      role: 'manager',
      status: 'active',
    }).onConflictDoNothing();
  }

  // Create 50 employees spread across branches
  const employees = [];
  for (let i = 1; i <= 50; i++) {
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

  // Sample attendance records for last 7 days (first 10 employees)
  const sampleEmployees = employees.slice(0, 10);
  for (const emp of sampleEmployees) {
    for (let day = 1; day <= 7; day++) {
      const checkInDate = daysAgo(day);
      // Skip weekends
      const dow = checkInDate.getDay();
      if (dow === 0 || dow === 6) continue;

      const isLate = Math.random() < 0.15;
      const checkInHour = isLate ? 8 + Math.floor(Math.random() * 2) + 1 : 8;
      const checkInMinute = isLate ? Math.floor(Math.random() * 59) : Math.floor(Math.random() * 10);

      checkInDate.setHours(checkInHour, checkInMinute, 0, 0);

      const checkOutDate = new Date(checkInDate);
      checkOutDate.setHours(17, Math.floor(Math.random() * 30), 0, 0);

      await db.insert(attendanceRecords).values({
        id: `att-${emp.id}-day${day}`,
        userId: emp.id,
        branchId: emp.branchId,
        checkInAt: checkInDate,
        checkOutAt: checkOutDate,
        checkInMethod: CheckMethod.WIFI,
        checkOutMethod: CheckMethod.WIFI,
        status: isLate ? AttendanceStatus.LATE : AttendanceStatus.ON_TIME,
        isManual: false,
        wifiSsid: `COMPANY_BRANCH`,
      }).onConflictDoNothing();
    }
  }

  // Sample leave requests (a mix of statuses)
  const leaveData = [
    {
      id: 'leave-001',
      userId: 'emp-001',
      type: LeaveType.ANNUAL,
      startDate: dateStr(3),
      endDate: dateStr(3),
      reason: 'Personal appointment',
      status: LeaveStatus.APPROVED,
      approvedBy: 'manager-001',
    },
    {
      id: 'leave-002',
      userId: 'emp-002',
      type: LeaveType.SICK,
      startDate: dateStr(5),
      endDate: dateStr(4),
      reason: 'Flu and fever',
      status: LeaveStatus.APPROVED,
      approvedBy: 'manager-001',
    },
    {
      id: 'leave-003',
      userId: 'emp-003',
      type: LeaveType.PERSONAL,
      startDate: dateStr(1),
      endDate: dateStr(1),
      reason: 'Family event',
      status: LeaveStatus.PENDING,
    },
    {
      id: 'leave-004',
      userId: 'emp-004',
      type: LeaveType.ANNUAL,
      startDate: dateStr(10),
      endDate: dateStr(8),
      reason: 'Vacation',
      status: LeaveStatus.REJECTED,
      approvedBy: 'manager-002',
    },
    {
      id: 'leave-005',
      userId: 'emp-005',
      type: LeaveType.UNPAID,
      startDate: dateStr(2),
      endDate: dateStr(2),
      reason: 'Urgent personal matter',
      status: LeaveStatus.PENDING,
    },
  ];

  for (const leave of leaveData) {
    await db.insert(leaveRequests).values({
      ...leave,
      approvedAt: leave.approvedBy ? daysAgo(1) : undefined,
    } as any).onConflictDoNothing();
  }

  // Sample special days (1 holiday + 1 extra_work)
  await db.insert(specialDays).values({
    id: 'special-001',
    type: SpecialDayType.HOLIDAY,
    scope: SpecialDayScope.SYSTEM,
    date: dateStr(-7), // 7 days in the future
    title: 'Ngày Giải phóng miền Nam 30/4',
    description: 'Nghỉ lễ toàn quốc',
    createdBy: adminId,
  }).onConflictDoNothing();

  await db.insert(specialDays).values({
    id: 'special-002',
    type: SpecialDayType.EXTRA_WORK,
    scope: SpecialDayScope.BRANCH,
    branchId: 'branch-hq',
    date: dateStr(-14), // 14 days in the future
    title: 'Sprint Demo Day',
    description: 'Toàn bộ nhân viên HQ làm việc cuối tuần cho demo',
    streakMode: StreakMode.ALL_HANDS,
    createdBy: adminId,
  }).onConflictDoNothing();

  console.log('Seed complete!');
  console.log(`- 1 admin, ${managers.length} managers, ${employees.length} employees`);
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
