import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock database providers
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db
vi.mock('@smart-attendance/db', () => ({
  user: {
    id: 'id',
    role: 'role',
    branchId: 'branchId',
    status: 'status',
  },
  branches: {
    id: 'id',
    name: 'name',
  },
  leaderboardCache: {
    id: 'id',
    branchId: 'branchId',
    period: 'period',
    userRankings: 'userRankings',
    branchScore: 'branchScore',
    updatedAt: 'updatedAt',
  },
}));

// Mock drizzle-orm operators
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((f: unknown, v: unknown) => ({ f, v, op: 'eq' })),
  and: vi.fn((...c: unknown[]) => ({ c, op: 'and' })),
  isNull: vi.fn((f: unknown) => ({ f, op: 'isNull' })),
}));

import { LeaderboardService } from './leaderboard.service';
import { StreakService } from './streak.service';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeDb(overrides: Record<string, unknown> = {}) {
  const selectResult = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    then: vi.fn().mockImplementation((fn: (r: unknown[]) => unknown) => fn([])),
  };

  return {
    select: vi.fn().mockReturnValue(selectResult),
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockResolvedValue(undefined),
    }),
    update: vi.fn().mockReturnValue({
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(undefined),
    }),
    ...overrides,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('LeaderboardService', () => {
  let service: LeaderboardService;
  let mockStreakService: { calculateStreak: ReturnType<typeof vi.fn> };
  let mockDb: ReturnType<typeof makeDb>;

  beforeEach(() => {
    mockStreakService = {
      calculateStreak: vi.fn(),
    };
  });

  // ─── calculateBranchLeaderboard ────────────────────────────────────────────

  describe('calculateBranchLeaderboard', () => {
    it('returns sorted rankings by score descending', async () => {
      const employees = [
        { id: 'user-1', role: 'EMPLOYEE', branchId: 'branch-1', status: 'active' },
        { id: 'user-2', role: 'EMPLOYEE', branchId: 'branch-1', status: 'active' },
        { id: 'user-3', role: 'EMPLOYEE', branchId: 'branch-1', status: 'active' },
      ];

      // user-1: onTime=5, fullTime=3 → score = 5*3 + 3*5 = 30
      // user-2: onTime=10, fullTime=0 → score = 10*3 + 0*5 = 30... let's make distinct
      // user-1: onTime=2, fullTime=1 → score = 2*3 + 1*5 = 11
      // user-2: onTime=5, fullTime=2 → score = 5*3 + 2*5 = 25
      // user-3: onTime=1, fullTime=0 → score = 1*3 + 0*5 = 3
      mockStreakService.calculateStreak
        .mockResolvedValueOnce({ onTimeStreak: 2, fullTimeStreak: 1 }) // user-1 score=11
        .mockResolvedValueOnce({ onTimeStreak: 5, fullTimeStreak: 2 }) // user-2 score=25
        .mockResolvedValueOnce({ onTimeStreak: 1, fullTimeStreak: 0 }); // user-3 score=3

      mockDb = makeDb();
      // employees query returns employees
      const selectResult = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue(employees),
        then: vi.fn().mockImplementation((fn: (r: unknown[]) => unknown) => fn([])),
      };
      mockDb.select = vi.fn().mockReturnValue(selectResult);

      // For the upsert check (existing cache lookup), return empty
      selectResult.where = vi.fn()
        .mockResolvedValueOnce(employees) // employees query
        .mockImplementation(function(this: unknown) {
          return { then: (fn: (r: unknown[]) => unknown) => Promise.resolve(fn([])) };
        });

      service = new LeaderboardService(mockDb as unknown as any, mockStreakService as unknown as StreakService);
      const result = await service.calculateBranchLeaderboard('branch-1', '2026-04');

      // Should be sorted: user-2 (25), user-1 (11), user-3 (3)
      expect(result).toHaveLength(3);
      expect(result[0].userId).toBe('user-2');
      expect(result[0].score).toBe(25);
      expect(result[1].userId).toBe('user-1');
      expect(result[1].score).toBe(11);
      expect(result[2].userId).toBe('user-3');
      expect(result[2].score).toBe(3);
    });

    it('returns empty array when no employees in branch', async () => {
      mockDb = makeDb();
      const selectResult = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
        then: vi.fn().mockImplementation((fn: (r: unknown[]) => unknown) => fn([])),
      };
      mockDb.select = vi.fn().mockReturnValue(selectResult);

      service = new LeaderboardService(mockDb as unknown as any, mockStreakService as unknown as StreakService);
      const result = await service.calculateBranchLeaderboard('branch-empty', '2026-04');

      expect(result).toHaveLength(0);
      expect(mockStreakService.calculateStreak).not.toHaveBeenCalled();
    });

    it('calculates score as onTimeStreak * 3 + fullTimeStreak * 5', async () => {
      const employees = [
        { id: 'user-1', role: 'EMPLOYEE', branchId: 'branch-1', status: 'active' },
      ];

      mockStreakService.calculateStreak.mockResolvedValueOnce({
        onTimeStreak: 4,
        fullTimeStreak: 2,
      });

      mockDb = makeDb();
      const selectResult = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn()
          .mockResolvedValueOnce(employees)
          .mockImplementation(function() {
            return { then: (fn: (r: unknown[]) => unknown) => Promise.resolve(fn([])) };
          }),
      };
      mockDb.select = vi.fn().mockReturnValue(selectResult);

      service = new LeaderboardService(mockDb as unknown as any, mockStreakService as unknown as StreakService);
      const result = await service.calculateBranchLeaderboard('branch-1', '2026-04');

      // 4 * 3 + 2 * 5 = 12 + 10 = 22
      expect(result[0].score).toBe(22);
    });
  });

  // ─── getBranchLeaderboard ──────────────────────────────────────────────────

  describe('getBranchLeaderboard', () => {
    it('returns cached data when cache exists', async () => {
      const cachedRankings = [
        { userId: 'user-1', onTimeStreak: 5, fullTimeStreak: 2, score: 25 },
        { userId: 'user-2', onTimeStreak: 3, fullTimeStreak: 1, score: 14 },
      ];

      const cachedEntry = {
        id: 'branch:branch-1:2026-04',
        branchId: 'branch-1',
        period: '2026-04',
        userRankings: cachedRankings,
        branchScore: null,
      };

      mockDb = makeDb();
      const selectResult = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        then: vi.fn().mockImplementation((fn: (r: unknown[]) => unknown) => fn([cachedEntry])),
      };
      mockDb.select = vi.fn().mockReturnValue(selectResult);

      service = new LeaderboardService(mockDb as unknown as any, mockStreakService as unknown as StreakService);
      const result = await service.getBranchLeaderboard('branch-1', '2026-04');

      expect(result).toEqual(cachedRankings);
      // Should NOT call calculateStreak since we have cached data
      expect(mockStreakService.calculateStreak).not.toHaveBeenCalled();
    });

    it('calculates and caches when no cache exists', async () => {
      const employees = [
        { id: 'user-1', role: 'EMPLOYEE', branchId: 'branch-1', status: 'active' },
      ];

      mockStreakService.calculateStreak.mockResolvedValueOnce({
        onTimeStreak: 5,
        fullTimeStreak: 2,
      });

      mockDb = makeDb();
      let callCount = 0;
      const selectResult = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockImplementation(function(this: unknown) {
          callCount++;
          if (callCount === 1) {
            // First call: cache lookup → empty
            return { then: (fn: (r: unknown[]) => unknown) => Promise.resolve(fn([])) };
          } else if (callCount === 2) {
            // Second call: employees query
            return Promise.resolve(employees);
          } else {
            // Subsequent calls: cache check for upsert
            return { then: (fn: (r: unknown[]) => unknown) => Promise.resolve(fn([])) };
          }
        }),
      };
      mockDb.select = vi.fn().mockReturnValue(selectResult);

      service = new LeaderboardService(mockDb as unknown as any, mockStreakService as unknown as StreakService);
      const result = await service.getBranchLeaderboard('branch-1', '2026-04');

      expect(result).toHaveLength(1);
      expect(result[0].userId).toBe('user-1');
      expect(result[0].score).toBe(25); // 5*3 + 2*5 = 25
    });
  });

  // ─── calculateSystemLeaderboard ───────────────────────────────────────────

  describe('calculateSystemLeaderboard', () => {
    it('returns branch rankings sorted by score descending', async () => {
      const allBranches = [
        { id: 'branch-1', name: 'Branch One' },
        { id: 'branch-2', name: 'Branch Two' },
      ];

      mockDb = makeDb();

      // Track from() calls to differentiate branches vs leaderboardCache queries
      let fromCallCount = 0;
      const selectResult = {
        from: vi.fn().mockImplementation(function(this: unknown) {
          fromCallCount++;
          if (fromCallCount === 1) {
            // First from() call: select().from(branches) — returns branches array directly
            return Promise.resolve(allBranches);
          }
          // Subsequent from() calls: select().from(leaderboardCache) — return thenable with .where()
          return {
            where: vi.fn().mockReturnValue({
              then: (fn: (r: unknown[]) => unknown) => Promise.resolve(fn([])),
            }),
          };
        }),
        where: vi.fn().mockReturnValue({
          then: (fn: (r: unknown[]) => unknown) => Promise.resolve(fn([])),
        }),
      };
      mockDb.select = vi.fn().mockReturnValue(selectResult);

      service = new LeaderboardService(mockDb as unknown as any, mockStreakService as unknown as StreakService);

      // Spy on calculateBranchLeaderboard to avoid deep mock complexity
      const calcSpy = vi.spyOn(service, 'calculateBranchLeaderboard');
      calcSpy
        .mockResolvedValueOnce([
          { userId: 'user-1', onTimeStreak: 10, fullTimeStreak: 5, score: 55 },
          { userId: 'user-2', onTimeStreak: 4, fullTimeStreak: 2, score: 22 },
        ])
        .mockResolvedValueOnce([
          { userId: 'user-3', onTimeStreak: 20, fullTimeStreak: 10, score: 110 },
        ]);

      const result = await service.calculateSystemLeaderboard('2026-04');

      // branch-2: avg=110, branch-1: avg=(55+22)/2=38.5
      expect(result).toHaveLength(2);
      expect(result[0].branchId).toBe('branch-2');
      expect(result[0].position).toBe(1);
      expect(result[0].avgScore).toBe(110);
      expect(result[1].branchId).toBe('branch-1');
      expect(result[1].position).toBe(2);
      expect(result[1].avgScore).toBeCloseTo(38.5);
    });

    it('assigns branchScore of 0 for empty branches', async () => {
      const allBranches = [{ id: 'branch-empty', name: 'Empty Branch' }];

      mockDb = makeDb();
      let fromCallCount = 0;
      const selectResult = {
        from: vi.fn().mockImplementation(function(this: unknown) {
          fromCallCount++;
          if (fromCallCount === 1) {
            return Promise.resolve(allBranches);
          }
          return {
            where: vi.fn().mockReturnValue({
              then: (fn: (r: unknown[]) => unknown) => Promise.resolve(fn([])),
            }),
          };
        }),
        where: vi.fn().mockReturnValue({
          then: (fn: (r: unknown[]) => unknown) => Promise.resolve(fn([])),
        }),
      };
      mockDb.select = vi.fn().mockReturnValue(selectResult);

      service = new LeaderboardService(mockDb as unknown as any, mockStreakService as unknown as StreakService);
      vi.spyOn(service, 'calculateBranchLeaderboard').mockResolvedValueOnce([]);

      const result = await service.calculateSystemLeaderboard('2026-04');

      expect(result).toHaveLength(1);
      expect(result[0].avgScore).toBe(0);
      expect(result[0].totalEmployees).toBe(0);
    });
  });
});
