import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock database providers
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db
vi.mock('@smart-attendance/db', () => ({
  attendanceRecords: {},
  leaveRequests: {},
  specialDays: {},
  branches: {},
}));

// Mock drizzle-orm
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((f: unknown, v: unknown) => ({ f, v, op: 'eq' })),
  and: vi.fn((...c: unknown[]) => ({ c, op: 'and' })),
  gte: vi.fn((f: unknown, v: unknown) => ({ f, v, op: 'gte' })),
  lte: vi.fn((f: unknown, v: unknown) => ({ f, v, op: 'lte' })),
  desc: vi.fn((f: unknown) => ({ f, op: 'desc' })),
}));

import { BadgesService } from './badges.service';
import { StreakService } from './streak.service';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Build a minimal attendance record for a specific date string ("YYYY-MM-DD") */
function makeRecord(
  dateStr: string,
  checkIn: string,
  checkOut: string | null,
  isManual = false,
) {
  const [h1, m1] = checkIn.split(':').map(Number);
  const checkInAt = new Date(`${dateStr}T00:00:00`);
  checkInAt.setHours(h1, m1, 0, 0);

  let checkOutAt: Date | null = null;
  if (checkOut) {
    const [h2, m2] = checkOut.split(':').map(Number);
    checkOutAt = new Date(`${dateStr}T00:00:00`);
    checkOutAt.setHours(h2, m2, 0, 0);
  }

  return { checkInAt, checkOutAt, isManual };
}

/**
 * Build a mock db that returns the supplied data for a specific year-month.
 *
 * The select() chain is: db.select().from(table).where(...) — which drizzle
 * represents as a thenable (Promise-like). We model it as a simple builder
 * that resolves to the supplied array when .then() is called.
 */
function buildMockDb({
  branch,
  records,
  leaves,
  specials,
}: {
  branch: object | null;
  records: object[];
  leaves: object[];
  specials: object[];
}) {
  const branchResult = branch ? [branch] : [];

  // Each select().from().where() returns a thenable array
  const makeQuery = (data: object[]) => {
    const q: Record<string, unknown> = {};
    q.from = () => q;
    q.where = () => {
      const arr = [...data];
      // make it thenable
      (arr as unknown as Record<string, unknown>).then = (
        resolve: (v: unknown) => unknown,
      ) => Promise.resolve(data).then(resolve);
      return arr;
    };
    q.then = (resolve: (v: unknown) => unknown) =>
      Promise.resolve(branchResult).then(resolve);
    return q;
  };

  let callCount = 0;
  const datasets = [branchResult, records, leaves, specials];

  return {
    select: () => ({
      from: () => ({
        where: ((_cond: unknown) => {
          const data = datasets[callCount++] ?? [];
          return {
            then: (resolve: (v: unknown) => unknown) =>
              Promise.resolve(data).then(resolve),
            orderBy: () => ({
              then: (resolve: (v: unknown) => unknown) =>
                Promise.resolve(data).then(resolve),
            }),
          };
        }) as unknown,
        then: (resolve: (v: unknown) => unknown) =>
          Promise.resolve(branchResult).then(resolve),
      }),
    }),
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('BadgesService', () => {
  let service: BadgesService;
  let mockStreakService: { calculateStreak: ReturnType<typeof vi.fn> };
  let mockDb: ReturnType<typeof buildMockDb>;

  // Default branch with Mon–Fri 09:00–18:00 schedule
  const defaultBranch = {
    id: 'branch-1',
    workSchedule: {
      monday: { check_in: '09:00', check_out: '18:00' },
      tuesday: { check_in: '09:00', check_out: '18:00' },
      wednesday: { check_in: '09:00', check_out: '18:00' },
      thursday: { check_in: '09:00', check_out: '18:00' },
      friday: { check_in: '09:00', check_out: '18:00' },
    },
  };

  beforeEach(() => {
    mockStreakService = {
      calculateStreak: vi.fn().mockResolvedValue({
        onTimeStreak: 0,
        fullTimeStreak: 0,
      }),
    };

    mockDb = buildMockDb({
      branch: defaultBranch,
      records: [],
      leaves: [],
      specials: [],
    });

    service = new BadgesService(
      mockStreakService as unknown as StreakService,
      mockDb as unknown as import('@smart-attendance/db').Database,
    );
  });

  it('user with 7-day on-time streak gets the 7-day on-time badge', async () => {
    mockStreakService.calculateStreak.mockResolvedValue({
      onTimeStreak: 7,
      fullTimeStreak: 0,
    });

    const badges = await service.checkBadges('user-1', 'branch-1');

    const badgeIds = badges.map((b) => b.id);
    expect(badgeIds).toContain('on-time-7');
    expect(badgeIds).not.toContain('on-time-30');
    expect(badgeIds).not.toContain('on-time-90');
  });

  it('user with 30-day on-time streak gets both 7-day and 30-day on-time badges', async () => {
    mockStreakService.calculateStreak.mockResolvedValue({
      onTimeStreak: 30,
      fullTimeStreak: 0,
    });

    const badges = await service.checkBadges('user-1', 'branch-1');

    const badgeIds = badges.map((b) => b.id);
    expect(badgeIds).toContain('on-time-7');
    expect(badgeIds).toContain('on-time-30');
    expect(badgeIds).not.toContain('on-time-90');
  });

  it('user with 90-day on-time streak gets all three on-time badges', async () => {
    mockStreakService.calculateStreak.mockResolvedValue({
      onTimeStreak: 90,
      fullTimeStreak: 0,
    });

    const badges = await service.checkBadges('user-1', 'branch-1');

    const badgeIds = badges.map((b) => b.id);
    expect(badgeIds).toContain('on-time-7');
    expect(badgeIds).toContain('on-time-30');
    expect(badgeIds).toContain('on-time-90');
  });

  it('user with 7-day full-time streak gets the 7-day full-time badge', async () => {
    mockStreakService.calculateStreak.mockResolvedValue({
      onTimeStreak: 0,
      fullTimeStreak: 7,
    });

    const badges = await service.checkBadges('user-1', 'branch-1');

    const badgeIds = badges.map((b) => b.id);
    expect(badgeIds).toContain('full-time-7');
    expect(badgeIds).not.toContain('full-time-30');
  });

  it('user with 30-day full-time streak gets both full-time badges', async () => {
    mockStreakService.calculateStreak.mockResolvedValue({
      onTimeStreak: 0,
      fullTimeStreak: 30,
    });

    const badges = await service.checkBadges('user-1', 'branch-1');

    const badgeIds = badges.map((b) => b.id);
    expect(badgeIds).toContain('full-time-7');
    expect(badgeIds).toContain('full-time-30');
  });

  it('user with 0 streak gets no badges', async () => {
    const badges = await service.checkBadges('user-1', 'branch-1');

    expect(badges).toHaveLength(0);
  });

  it('user with both on-time and full-time streaks gets badges for both', async () => {
    mockStreakService.calculateStreak.mockResolvedValue({
      onTimeStreak: 30,
      fullTimeStreak: 7,
    });

    const badges = await service.checkBadges('user-1', 'branch-1');

    const badgeIds = badges.map((b) => b.id);
    expect(badgeIds).toContain('on-time-7');
    expect(badgeIds).toContain('on-time-30');
    expect(badgeIds).toContain('full-time-7');
    expect(badgeIds).not.toContain('full-time-30');
  });

  it('earned badges include earnedAt date', async () => {
    mockStreakService.calculateStreak.mockResolvedValue({
      onTimeStreak: 7,
      fullTimeStreak: 0,
    });

    const badges = await service.checkBadges('user-1', 'branch-1');

    expect(badges[0].earnedAt).toBeInstanceOf(Date);
  });

  // ─── Perfect Month ──────────────────────────────────────────────────────────

  describe('checkPerfectMonth', () => {
    /**
     * March 2025: 31 days.  Weekends = 8 days (Sat/Sun).
     * Working days (Mon–Fri): 21 days.
     * We'll supply on-time, full-time attendance for every weekday.
     */
    const YEAR_MONTH = '2025-03';

    // Returns "2025-03-DD" weekday strings for March 2025
    function marchWeekdays(): string[] {
      const days: string[] = [];
      for (let d = 1; d <= 31; d++) {
        const date = new Date(`2025-03-${String(d).padStart(2, '0')}T00:00:00`);
        const dow = date.getDay(); // 0=Sun, 6=Sat
        if (dow !== 0 && dow !== 6) {
          days.push(`2025-03-${String(d).padStart(2, '0')}`);
        }
      }
      return days;
    }

    it('perfect month: all weekdays on-time and full-time → badge earned', async () => {
      const weekdays = marchWeekdays();
      const records = weekdays.map((d) => makeRecord(d, '08:55', '18:05'));

      const db = buildMockDb({
        branch: defaultBranch,
        records,
        leaves: [],
        specials: [],
      });

      const svc = new BadgesService(
        mockStreakService as unknown as StreakService,
        db as unknown as import('@smart-attendance/db').Database,
      );

      const result = await svc.checkPerfectMonth('user-1', 'branch-1', YEAR_MONTH);
      expect(result).toBe(true);
    });

    it('perfect month: one late check-in → badge NOT earned', async () => {
      const weekdays = marchWeekdays();
      const records = weekdays.map((d, i) =>
        // Make the 5th weekday late (09:10 > 09:00)
        makeRecord(d, i === 4 ? '09:10' : '08:55', '18:05'),
      );

      const db = buildMockDb({
        branch: defaultBranch,
        records,
        leaves: [],
        specials: [],
      });

      const svc = new BadgesService(
        mockStreakService as unknown as StreakService,
        db as unknown as import('@smart-attendance/db').Database,
      );

      const result = await svc.checkPerfectMonth('user-1', 'branch-1', YEAR_MONTH);
      expect(result).toBe(false);
    });

    it('perfect month: approved paid leave on one day → badge still earned', async () => {
      const weekdays = marchWeekdays();
      // Leave on first weekday (2025-03-03, which is a Monday)
      const leaveDay = weekdays[0];
      const workDays = weekdays.slice(1);
      const records = workDays.map((d) => makeRecord(d, '08:55', '18:05'));

      const db = buildMockDb({
        branch: defaultBranch,
        records,
        leaves: [
          {
            userId: 'user-1',
            startDate: leaveDay,
            endDate: leaveDay,
            type: 'annual', // paid leave
            status: 'approved',
          },
        ],
        specials: [],
      });

      const svc = new BadgesService(
        mockStreakService as unknown as StreakService,
        db as unknown as import('@smart-attendance/db').Database,
      );

      const result = await svc.checkPerfectMonth('user-1', 'branch-1', YEAR_MONTH);
      expect(result).toBe(true);
    });

    it('perfect month: absent on a working day → badge NOT earned', async () => {
      const weekdays = marchWeekdays();
      // Skip the 3rd weekday (absence)
      const records = weekdays
        .filter((_, i) => i !== 2)
        .map((d) => makeRecord(d, '08:55', '18:05'));

      const db = buildMockDb({
        branch: defaultBranch,
        records,
        leaves: [],
        specials: [],
      });

      const svc = new BadgesService(
        mockStreakService as unknown as StreakService,
        db as unknown as import('@smart-attendance/db').Database,
      );

      const result = await svc.checkPerfectMonth('user-1', 'branch-1', YEAR_MONTH);
      expect(result).toBe(false);
    });
  });
});
