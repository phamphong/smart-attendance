import { test as base, Page } from '@playwright/test';

export const ADMIN = {
  id: 'admin-1',
  name: 'System Admin',
  email: 'admin@company.com',
  role: 'admin' as const,
  branchId: null,
};

export const MANAGER = {
  id: 'mgr-1',
  name: 'Manager One',
  email: 'manager1@company.com',
  role: 'manager' as const,
  branchId: 'branch-1',
};

// Default canned responses for each endpoint, keyed by `METHOD PATH`.
// Tests can override per-test via mockApi(page, { 'GET /api/...': ... }).
function defaultMocks() {
  return {
    'GET /api/auth/get-session': { user: ADMIN, session: { id: 's-1' } },
    // Branches
    'GET /api/branches': {
      data: [
        { id: 'branch-1', name: 'HQ', address: '1 Main', latitude: 10, longitude: 106, geofenceRadius: 100, locationMethod: 'wifi_only', workSchedule: {}, wifiConfigs: [] },
        { id: 'branch-2', name: 'Branch 2', address: '2 Main', latitude: 10, longitude: 106, geofenceRadius: 100, locationMethod: 'gps_only', workSchedule: {}, wifiConfigs: [] },
      ],
      meta: { cursor: null, hasMore: false },
      error: null,
    },
    // Users
    'GET /api/users': {
      data: [
        { id: 'emp-1', name: 'Alice', email: 'alice@co.com', employeeCode: 'EMP001', role: 'employee', branchId: 'branch-1', status: 'active' },
        { id: 'emp-2', name: 'Bob', email: 'bob@co.com', employeeCode: 'EMP002', role: 'employee', branchId: 'branch-2', status: 'active' },
      ],
      meta: { cursor: null, hasMore: false },
      error: null,
    },
    // Attendance
    'GET /api/attendance': { data: [], meta: { cursor: null, hasMore: false }, error: null },
    'GET /api/attendance/me': { data: [], meta: { cursor: null, hasMore: false }, error: null },
    'GET /api/attendance/today': { data: null, meta: null, error: null },
    // Leave
    'GET /api/leaves': { data: [], meta: { cursor: null, hasMore: false }, error: null },
    'GET /api/leaves/me': { data: [], meta: { cursor: null, hasMore: false }, error: null },
    'GET /api/leaves/balance': {
      data: {
        annual: { total: 12, used: 2, remaining: 10 },
        sick: { total: 5, used: 0, remaining: 5 },
        personal: { total: 3, used: 1, remaining: 2 },
        unpaid: { total: null, used: 0, remaining: null },
      },
      meta: null, error: null,
    },
    'GET /api/leaves/branch/*': { data: [], meta: { cursor: null, hasMore: false }, error: null },
    // Special days
    'GET /api/special-days': { data: [], meta: null, error: null },
    // Leaderboard
    'GET /api/leaderboard/branch/*': {
      data: [
        { position: 1, userId: 'emp-1', name: 'Alice', onTimeStreak: 10, fullTimeStreak: 5, score: 55 },
        { position: 2, userId: 'emp-2', name: 'Bob', onTimeStreak: 4, fullTimeStreak: 2, score: 22 },
      ],
      meta: { period: '2026-04' }, error: null,
    },
    'GET /api/leaderboard/system': {
      data: [
        { position: 1, branchId: 'branch-1', branchName: 'HQ', avgScore: 40, totalEmployees: 10 },
      ],
      meta: { period: '2026-04' }, error: null,
    },
    'GET /api/badges/me': { data: [], meta: null, error: null },
    // Notifications
    'GET /api/notifications/preferences': {
      data: [
        { id: 'p-1', userId: 'admin-1', notificationType: 'checkin_reminder', pushEnabled: true, inAppEnabled: true, emailEnabled: false, createdAt: '', updatedAt: '' },
      ],
      meta: null, error: null,
    },
    'GET /api/notifications': { data: [], meta: null, error: null },
    'GET /api/notifications/unread-count': { data: 0, meta: null, error: null },
    // Reports
    'GET /api/reports/history': { data: [], meta: { cursor: null, hasMore: false }, error: null },
    'GET /api/report-schedules': { data: [], meta: { cursor: null, hasMore: false }, error: null },
    // Dashboard
    'GET /api/dashboard/today-summary': {
      data: { totalEmployees: 20, present: 15, late: 2, absent: 2, onLeave: 1, onTimeRate: 88.24 },
      meta: null, error: null,
    },
    'GET /api/dashboard/trend': {
      data: [
        { date: '2026-04-11', present: 10, late: 1, absent: 0, total: 11 },
        { date: '2026-04-12', present: 12, late: 0, absent: 1, total: 13 },
      ],
      meta: null, error: null,
    },
    'GET /api/dashboard/branch-comparison': {
      data: [
        { branchId: 'branch-1', branchName: 'HQ', present: 10, late: 1, absent: 0, total: 11, onTimeRate: 90.9 },
      ],
      meta: null, error: null,
    },
    'GET /api/dashboard/top-branches': {
      data: [
        { rank: 1, branchId: 'branch-1', branchName: 'HQ', onTimeRate: 90.9, totalEmployees: 10 },
      ],
      meta: null, error: null,
    },
    'GET /api/dashboard/layout': { data: null, meta: null, error: null },
    // Devices
    'GET /api/devices/my': { data: [], meta: null, error: null },
    'GET /api/devices/active': { data: null, meta: null, error: null },
  };
}

export type MockOverrides = Record<string, unknown>;

export async function mockApi(page: Page, overrides: MockOverrides = {}) {
  const mocks = { ...defaultMocks(), ...overrides };

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    const key = `${method} ${path}`;

    // Exact match first
    if (mocks[key] !== undefined) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mocks[key]) });
    }
    // Wildcard match (endpoints with path params — GET /api/leaderboard/branch/xyz)
    for (const k of Object.keys(mocks)) {
      if (!k.includes('*')) continue;
      const [m, p] = k.split(' ');
      if (m !== method) continue;
      const regex = new RegExp('^' + p.replace(/\*/g, '[^/]+') + '$');
      if (regex.test(path)) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mocks[k]) });
      }
    }
    // Mutations default success
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { id: 'new-1' }, meta: null, error: null }) });
    }
    // Unknown GET — empty data
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: null, meta: null, error: null }) });
  });
}

interface Fixtures {
  authedPage: Page;
}

export const test = base.extend<Fixtures>({
  authedPage: async ({ page }, use) => {
    await mockApi(page);
    await page.goto('/');
    // Wait for AppLayout to render (sidebar present)
    await page.waitForSelector('aside, nav', { timeout: 10_000 }).catch(() => {});
    await use(page);
  },
});

export { expect } from '@playwright/test';
