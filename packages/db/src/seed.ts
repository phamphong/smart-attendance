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
