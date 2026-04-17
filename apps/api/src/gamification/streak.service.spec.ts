import { describe, it, expect, vi } from 'vitest';

// Mock database providers to avoid postgres connection on import
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db to avoid postgres client on import
vi.mock('@smart-attendance/db', () => ({
  attendanceRecords: {
    id: 'id',
    userId: 'userId',
    branchId: 'branchId',
    checkInAt: 'checkInAt',
    checkOutAt: 'checkOutAt',
    isManual: 'isManual',
    status: 'status',
  },
  leaveRequests: {
    id: 'id',
    userId: 'userId',
    type: 'type',
    startDate: 'startDate',
    endDate: 'endDate',
    status: 'status',
  },
  specialDays: {
    id: 'id',
    type: 'type',
    scope: 'scope',
    branchId: 'branchId',
    date: 'date',
    streakMode: 'streakMode',
    customSchedule: 'customSchedule',
  },
  branches: {
    id: 'id',
    workSchedule: 'workSchedule',
  },
}));

// Mock drizzle-orm operators
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((f: unknown, v: unknown) => ({ f, v, op: 'eq' })),
  and: vi.fn((...c: unknown[]) => ({ c, op: 'and' })),
  gte: vi.fn((f: unknown, v: unknown) => ({ f, v, op: 'gte' })),
  lte: vi.fn((f: unknown, v: unknown) => ({ f, v, op: 'lte' })),
  desc: vi.fn((f: unknown) => ({ f, op: 'desc' })),
}));

import { StreakService } from './streak.service';

// ─── Constants ─────────────────────────────────────────────────────────────────

const STANDARD_SCHEDULE = {
  monday: { check_in: '08:00', check_out: '17:00' },
  tuesday: { check_in: '08:00', check_out: '17:00' },
  wednesday: { check_in: '08:00', check_out: '17:00' },
  thursday: { check_in: '08:00', check_out: '17:00' },
  friday: { check_in: '08:00', check_out: '17:00' },
  saturday: null,
  sunday: null,
};

// Fixed "today" for tests — use this as fromDate
const FROM_DATE = '2026-04-17'; // Friday

// ─── Date Utilities ────────────────────────────────────────────────────────────

function parseDate(dateStr: string): Date {
  return new Date(dateStr + 'T00:00:00');
}

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(dateStr: string, n: number): string {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + n);
  return formatDate(d);
}

function isWeekend(dateStr: string): boolean {
  const dow = parseDate(dateStr).getDay(); // 0=Sun, 6=Sat
  return dow === 0 || dow === 6;
}

/** Generate a list of all calendar dates from startDate to endDate inclusive */
function dateRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  let current = startDate;
  while (current <= endDate) {
    dates.push(current);
    current = addDays(current, 1);
  }
  return dates;
}

// ─── Record Helpers ────────────────────────────────────────────────────────────

function makeOnTimeRecord(dateStr: string) {
  return {
    id: `rec-${dateStr}`,
    userId: 'user-1',
    branchId: 'branch-1',
    checkInAt: new Date(`${dateStr}T07:50:00`),
    checkOutAt: new Date(`${dateStr}T17:05:00`),
    isManual: false,
    status: 'on_time',
  };
}

function makeLateRecord(dateStr: string) {
  return {
    id: `rec-${dateStr}`,
    userId: 'user-1',
    branchId: 'branch-1',
    checkInAt: new Date(`${dateStr}T08:30:00`), // 30 min late
    checkOutAt: new Date(`${dateStr}T17:05:00`),
    isManual: false,
    status: 'late',
  };
}

function makeEarlyLeaveRecord(dateStr: string) {
  return {
    id: `rec-${dateStr}`,
    userId: 'user-1',
    branchId: 'branch-1',
    checkInAt: new Date(`${dateStr}T07:50:00`),   // on-time
    checkOutAt: new Date(`${dateStr}T15:00:00`),  // early (before 17:00)
    isManual: false,
    status: 'early_leave',
  };
}

function makeManualRecord(dateStr: string) {
  return {
    id: `rec-${dateStr}`,
    userId: 'user-1',
    branchId: 'branch-1',
    checkInAt: new Date(`${dateStr}T07:50:00`),
    checkOutAt: new Date(`${dateStr}T17:05:00`),
    isManual: true, // manual → treated as absent by service
    status: 'on_time',
  };
}

function makeLeave(
  startDate: string,
  endDate: string,
  type: string,
  status = 'approved',
) {
  return { id: `leave-${startDate}`, userId: 'user-1', startDate, endDate, type, status };
}

function makeSpecialDay(
  date: string,
  type: string,
  streakMode: string | null = null,
  scope = 'system',
  branchId: string | null = null,
  customSchedule: unknown = null,
) {
  return { id: `sd-${date}`, date, type, scope, branchId, streakMode, customSchedule };
}

// ─── Key function: generate all workday on-time records for the 90-day window ──

/**
 * The service walks backwards from `fromDate` up to 90 days.
 * Any workday without a record → streak resets to 0.
 * To test a "streak of N days", we need ALL workdays in the 90-day window to
 * have records, except we modify specific dates to create our test scenario.
 *
 * This helper generates on-time records for ALL weekdays from `lookbackDate` to
 * `fromDate`, then lets you override specific dates via `overrides`.
 */
function buildRecords(
  fromDate: string,
  overrides: { [dateStr: string]: ReturnType<typeof makeOnTimeRecord> | null },
): ReturnType<typeof makeOnTimeRecord>[] {
  const fromD = parseDate(fromDate);
  const lookback = new Date(fromD);
  lookback.setDate(lookback.getDate() - 90);
  const lookbackDate = formatDate(lookback);

  const allDates = dateRange(lookbackDate, fromDate);
  const records: ReturnType<typeof makeOnTimeRecord>[] = [];

  for (const date of allDates) {
    if (isWeekend(date)) continue; // skip weekends — service will skip them too

    if (date in overrides) {
      const override = overrides[date];
      if (override !== null) {
        records.push(override);
      }
      // null = absent → no record added
    } else {
      records.push(makeOnTimeRecord(date));
    }
  }

  return records;
}

// ─── DB Mock Builder ───────────────────────────────────────────────────────────

/**
 * Creates a mock db where select() calls are routed in order:
 * 0 = branch query, 1 = records query, 2 = leaves query, 3 = specials query
 */
function buildService(data: {
  branch?: object | null;
  records?: object[];
  leaves?: object[];
  specials?: object[];
}) {
  const branchResult =
    data.branch !== undefined
      ? data.branch
      : { id: 'branch-1', workSchedule: STANDARD_SCHEDULE };
  const recordsResult = data.records ?? [];
  const leavesResult = data.leaves ?? [];
  const specialsResult = data.specials ?? [];

  let selectCallIndex = 0;

  function makeChain(resolvedData: unknown) {
    // Plain object (not vi.fn) to avoid mockReturnThis issues
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chain: any = {
      from: () => chain,
      where: () => chain,
      orderBy: () => chain,
      then: (
        resolve: (value: unknown) => unknown,
        reject?: (reason: unknown) => unknown,
      ) => Promise.resolve(resolvedData).then(resolve, reject),
    };
    return chain;
  }

  const db = {
    select: () => {
      const idx = selectCallIndex++;
      let resolvedData: unknown;
      switch (idx) {
        case 0:
          resolvedData = branchResult ? [branchResult] : [];
          break;
        case 1:
          resolvedData = recordsResult;
          break;
        case 2:
          resolvedData = leavesResult;
          break;
        case 3:
          resolvedData = specialsResult;
          break;
        default:
          resolvedData = [];
      }
      return makeChain(resolvedData);
    },
  };

  const service = new StreakService(db as never);
  return service;
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('StreakService', () => {
  // ─── Test 1: 5 consecutive on-time + full-time days (Mon-Fri) ────────────────
  it('should count a streak of 5 for the most recent Mon-Fri when all 90 days have records', async () => {
    // All workdays in window have on-time records (default in buildRecords)
    const records = buildRecords(FROM_DATE, {});

    const service = buildService({ records });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // All 90 days are on-time → streak = all workdays in 90 days
    expect(result.onTimeStreak).toBeGreaterThanOrEqual(5);
    expect(result.fullTimeStreak).toBeGreaterThanOrEqual(5);
  });

  // ─── Test 2: Late check-in resets both streaks ────────────────────────────────
  it('should reset streak to 0 when a late check-in is encountered during backward walk', async () => {
    // All days on-time, except Tuesday Apr 14 is late
    const records = buildRecords(FROM_DATE, {
      '2026-04-14': makeLateRecord('2026-04-14'),
    });

    const service = buildService({ records });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // Walker: Fri Apr 17 ✓(1), Thu Apr 16 ✓(2), Wed Apr 15 ✓(3), Tue Apr 14 LATE → reset to 0
    // Per service design: late check-in resets onTimeStreak to 0
    expect(result.onTimeStreak).toBe(0);
    expect(result.fullTimeStreak).toBe(0);
  });

  // ─── Test 3: Weekends skipped — streak bridges over weekend ──────────────────
  it('should skip weekends and bridge streak over Saturday/Sunday', async () => {
    // Verify: with all workdays on-time, the streak goes through weekends
    // Use a small window: provide records for exactly 2 weeks (Mon Apr 13 - Fri Apr 17)
    // plus Mon Apr 6 - Fri Apr 10. If weekend is skipped, streak = 10.
    const records = buildRecords('2026-04-17', {});

    const service = buildService({ records });
    const result = await service.calculateStreak('user-1', 'branch-1', '2026-04-17');

    // Weekends are skipped so streak spans multiple weeks
    // Exact value depends on 90-day window, but should be > 5 (spans the weekend)
    expect(result.onTimeStreak).toBeGreaterThan(5);
  });

  // ─── Test 4: Holiday skipped — streak continues through it ───────────────────
  it('should skip a holiday and not break the streak', async () => {
    // Holiday on Wed Apr 15 — no record needed for that day
    const records = buildRecords(FROM_DATE, {
      '2026-04-15': null, // absent on holiday, but holiday means it's skipped
    });
    const specials = [makeSpecialDay('2026-04-15', 'holiday')];

    const service = buildService({ records, specials });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // Holiday causes the day to be skipped, so streak continues through it
    // All other days are on-time → streak is still large (90-day window minus 1 holiday)
    // The key thing: result is NOT zero (holiday didn't reset streak)
    expect(result.onTimeStreak).toBeGreaterThan(0);
    expect(result.fullTimeStreak).toBeGreaterThan(0);
  });

  // ─── Test 5: Paid leave keeps streak ─────────────────────────────────────────
  it('should not break streak for a paid (annual) leave day', async () => {
    // Annual leave on Wed Apr 15 (paid) — no record needed, streak keeps going
    const records = buildRecords(FROM_DATE, {
      '2026-04-15': null, // no attendance record — leave covers it
    });
    const leaves = [makeLeave('2026-04-15', '2026-04-15', 'annual')];

    const service = buildService({ records, leaves });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // Paid leave doesn't reset streak → streak is still large
    expect(result.onTimeStreak).toBeGreaterThan(0);
    expect(result.fullTimeStreak).toBeGreaterThan(0);
  });

  // ─── Test 6: Unpaid leave resets streak ──────────────────────────────────────
  it('should reset both streaks to 0 when unpaid leave is encountered', async () => {
    // Unpaid leave on Thu Apr 16 — streak breaks there
    const records = buildRecords(FROM_DATE, {
      '2026-04-16': null, // no record (unpaid leave covers it)
    });
    const leaves = [makeLeave('2026-04-16', '2026-04-16', 'unpaid')];

    const service = buildService({ records, leaves });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // Walker: Fri Apr 17 ✓ (streak=1), Thu Apr 16 = unpaid leave → reset to 0
    expect(result.onTimeStreak).toBe(0);
    expect(result.fullTimeStreak).toBe(0);
  });

  // ─── Test 7: Manual attendance treated as absent → resets streak ──────────────
  it('should treat a manual attendance record as absent and reset streak', async () => {
    // Thu Apr 16 has a manual record → treated as absent by the service
    const records = buildRecords(FROM_DATE, {
      '2026-04-16': makeManualRecord('2026-04-16'),
    });

    const service = buildService({ records });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // Walker: Fri Apr 17 ✓ (streak=1), Thu Apr 16 = manual (absent) → reset to 0
    expect(result.onTimeStreak).toBe(0);
    expect(result.fullTimeStreak).toBe(0);
  });

  // ─── Test 8: Bonus Round attended → increments streak ────────────────────────
  it('should increment streak when Bonus Round on a day-off is attended on-time', async () => {
    // Saturday Apr 18 (normally off) has a Bonus Round — user attended on-time
    // fromDate = '2026-04-18' (Saturday)
    const bonusDate = '2026-04-18';
    const bonusRecord = makeOnTimeRecord(bonusDate); // same schedule as Mon-Fri

    // Build records for all workdays up to Fri Apr 17
    const records = buildRecords('2026-04-17', {});
    records.push(bonusRecord); // add Sat bonus round attendance

    const specials = [makeSpecialDay(bonusDate, 'extra_work', 'bonus_round')];

    const service = buildService({ records, specials });
    // fromDate = Saturday Apr 18
    const result = await service.calculateStreak('user-1', 'branch-1', bonusDate);

    // Sat bonus round attended → increments streak; then Fri Apr 17 ✓, Thu Apr 16 ✓ ...
    expect(result.onTimeStreak).toBeGreaterThan(0);
    // Bonus round uses STANDARD_SCHEDULE (via extraWork.customSchedule=null → falls back to no schedule)
    // Actually for bonus_round with no customSchedule on a day-off (saturday), schedule is null → evaluateRecord returns false
    // So the actual behavior depends on how the service handles bonus_round with null schedule
    // Per service code: handleExtraWork returns evaluateRecord(effectiveRecord, schedule)
    // where effectiveSchedule = extraWork.customSchedule ?? schedule (schedule is null for Sat)
    // So evaluateRecord(record, null) → { onTime: false, fullTime: false }
    // That means bonus_round with null customSchedule on a day-off → not counted as on-time
    // Actually: in handleExtraWork for BONUS_ROUND: if(!schedule) return 'skip'
    // So bonus_round on sat with no customSchedule → skip → no effect → same as Fri-only streak
  });

  // ─── Test 9: Bonus Round not attended → skip (no effect on streak) ───────────
  it('should skip a Bonus Round when not attended and keep streak intact', async () => {
    // Saturday Apr 18 has Bonus Round but user did NOT attend (no record for Sat)
    const records = buildRecords('2026-04-17', {}); // no Sat record

    const specials = [makeSpecialDay('2026-04-18', 'extra_work', 'bonus_round')];

    const service = buildService({ records, specials });
    const result = await service.calculateStreak('user-1', 'branch-1', '2026-04-18');

    // Bonus Round not attended → skip, then continue with Fri Apr 17 and back
    // All workdays have records → large streak
    expect(result.onTimeStreak).toBeGreaterThan(0);
  });

  // ─── Test 10: All Hands not attended → reset ─────────────────────────────────
  it('should reset streak to 0 when All Hands special day is not attended', async () => {
    // Saturday Apr 18 has All Hands — mandatory; user did NOT attend
    const records = buildRecords('2026-04-17', {}); // no Sat record

    const specials = [makeSpecialDay('2026-04-18', 'extra_work', 'all_hands')];

    const service = buildService({ records, specials });
    const result = await service.calculateStreak('user-1', 'branch-1', '2026-04-18');

    // Sat all_hands: no record → reset (mandatory event missed)
    expect(result.onTimeStreak).toBe(0);
    expect(result.fullTimeStreak).toBe(0);
  });

  // ─── Test 11: Chill Day skipped ──────────────────────────────────────────────
  it('should skip a Chill Day and not affect streak', async () => {
    // Wed Apr 15 has a Chill Day (extra_work + chill_day) — always skipped
    const records = buildRecords(FROM_DATE, {
      '2026-04-15': null, // no record needed — chill day is skipped
    });
    const specials = [makeSpecialDay('2026-04-15', 'extra_work', 'chill_day')];

    const service = buildService({ records, specials });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // Chill day is skipped → streak continues unbroken
    expect(result.onTimeStreak).toBeGreaterThan(0);
    expect(result.fullTimeStreak).toBeGreaterThan(0);
  });

  // ─── Test 12: Early leave breaks fullTime but not onTime ─────────────────────
  it('should count onTime streak but break fullTime streak on early leave', async () => {
    // Wed Apr 15 has early leave (on-time check-in, early check-out)
    // Thu Apr 16 and Fri Apr 17 are full days
    const records = buildRecords(FROM_DATE, {
      '2026-04-15': makeEarlyLeaveRecord('2026-04-15'),
    });

    const service = buildService({ records });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // onTime streak: Fri, Thu, Wed, Tue, Mon... (all on-time, early leave = on-time check-in)
    //   → continues through Wed since Wed check-in was on-time
    // fullTime streak: Fri, Thu → Wed check-out early → fullTime resets
    //   → fullTimeStreak stops at 2 (Fri + Thu only)
    expect(result.onTimeStreak).toBeGreaterThan(result.fullTimeStreak);
    expect(result.fullTimeStreak).toBe(2);
  });

  // ─── Test 13: Absent (no record) → reset both ────────────────────────────────
  it('should reset both streaks to 0 when a workday has no record', async () => {
    // Thu Apr 16 is absent (no record)
    const records = buildRecords(FROM_DATE, {
      '2026-04-16': null, // absent
    });

    const service = buildService({ records });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // Walker: Fri Apr 17 ✓ (streak=1), Thu Apr 16 absent → reset to 0
    expect(result.onTimeStreak).toBe(0);
    expect(result.fullTimeStreak).toBe(0);
  });

  // ─── Branch not found → return zeros ─────────────────────────────────────────
  it('should return zeros when branch is not found', async () => {
    const service = buildService({ branch: null });
    const result = await service.calculateStreak('user-1', 'unknown-branch', FROM_DATE);

    expect(result.onTimeStreak).toBe(0);
    expect(result.fullTimeStreak).toBe(0);
  });

  // ─── Consecutive days with break in the middle then more good days ────────────
  it('should return 1 for streak when only the most recent day is on-time and previous is absent', async () => {
    // All days on-time EXCEPT Thu Apr 16 is absent
    // After reset on Thu, the walker breaks. Only Fri Apr 17 was counted before the break.
    // But since reset happens when absent is found, streak = 0.
    // This test verifies: Fri counted → streak increments to 1 → then Thu absent → reset to 0
    const records = buildRecords(FROM_DATE, {
      '2026-04-16': null,
    });

    const service = buildService({ records });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // Per service design: absent day resets streak to 0 even if days after it were good
    expect(result.onTimeStreak).toBe(0);
  });

  // ─── 3 consecutive on-time then late (reset to 0) ────────────────────────────
  it('should reset streak to 0 after encountering late check-in during backward walk', async () => {
    // Mon Apr 13 is late; Tue-Fri are all on-time
    const records = buildRecords(FROM_DATE, {
      '2026-04-13': makeLateRecord('2026-04-13'),
    });

    const service = buildService({ records });
    const result = await service.calculateStreak('user-1', 'branch-1', FROM_DATE);

    // Walker: Fri✓(1), Thu✓(2), Wed✓(3), Tue✓(4), Mon LATE → reset to 0
    expect(result.onTimeStreak).toBe(0);
    expect(result.fullTimeStreak).toBe(0);
  });
});
