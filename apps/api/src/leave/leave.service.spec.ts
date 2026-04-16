import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { LeaveType, LeaveStatus } from '@smart-attendance/shared';

// Mock the database providers module to avoid postgres connection on import
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db to avoid postgres client on import
vi.mock('@smart-attendance/db', () => ({
  leaveRequests: {
    id: 'id',
    userId: 'userId',
    type: 'type',
    startDate: 'startDate',
    endDate: 'endDate',
    reason: 'reason',
    status: 'status',
    approvedBy: 'approvedBy',
    approvedAt: 'approvedAt',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
  user: {
    id: 'id',
    name: 'name',
    email: 'email',
    role: 'role',
    branchId: 'branchId',
    status: 'status',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
}));

// Mock drizzle-orm operators
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
  gte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'gte' })),
  gt: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'gt' })),
  lt: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lt' })),
  lte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lte' })),
  ne: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'ne' })),
  desc: vi.fn((field: unknown) => ({ field, type: 'desc' })),
  or: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'or' })),
}));

import { LeaveService } from './leave.service';

// ─── Mock Data Helpers ─────────────────────────────────────────────────────────

function makeLeaveRequest(overrides: Partial<{
  id: string;
  userId: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string | null;
  status: LeaveStatus;
  approvedBy: string | null;
  approvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}> = {}) {
  return {
    id: 'leave-1',
    userId: 'user-1',
    type: LeaveType.ANNUAL,
    startDate: '2026-04-01',
    endDate: '2026-04-03',
    reason: 'Vacation',
    status: LeaveStatus.PENDING,
    approvedBy: null,
    approvedAt: null,
    createdAt: new Date('2026-03-15T10:00:00Z'),
    updatedAt: new Date('2026-03-15T10:00:00Z'),
    ...overrides,
  };
}

// ─── DB Mock Builder ───────────────────────────────────────────────────────────

function buildDbMock(options: {
  selectReturns?: unknown[];
  selectResolvers?: (() => unknown[])[];
  insertReturns?: ReturnType<typeof makeLeaveRequest>;
  updateReturns?: ReturnType<typeof makeLeaveRequest>;
} = {}) {
  const { selectReturns = [], insertReturns, updateReturns } = options;

  let selectCallCount = 0;
  const resolvers = options.selectResolvers ?? [];

  const buildSelectChain = () => {
    const returningFn = vi.fn();
    const limitFn = vi.fn();
    const orderByFn = vi.fn();
    const whereFn = vi.fn();
    const fromFn = vi.fn();
    const innerJoinFn = vi.fn();

    limitFn.mockImplementation(() => {
      const idx = selectCallCount - 1;
      const data = resolvers[idx] ? resolvers[idx]() : selectReturns;
      return Promise.resolve(data);
    });

    orderByFn.mockReturnValue({ limit: limitFn, where: whereFn });
    whereFn.mockReturnValue({ limit: limitFn, orderBy: orderByFn });
    innerJoinFn.mockReturnValue({ where: whereFn, orderBy: orderByFn, limit: limitFn });
    fromFn.mockReturnValue({ where: whereFn, orderBy: orderByFn, limit: limitFn, innerJoin: innerJoinFn });

    return { from: fromFn };
  };

  const selectFn = vi.fn().mockImplementation(() => {
    selectCallCount++;
    return buildSelectChain();
  });

  const insertReturningFn = vi.fn().mockResolvedValue(insertReturns ? [insertReturns] : []);
  const insertValuesFn = vi.fn().mockReturnValue({ returning: insertReturningFn });
  const insertFn = vi.fn().mockReturnValue({ values: insertValuesFn });

  const updateReturningFn = vi.fn().mockResolvedValue(updateReturns ? [updateReturns] : []);
  const updateWhereFn = vi.fn().mockReturnValue({ returning: updateReturningFn });
  const updateSetFn = vi.fn().mockReturnValue({ where: updateWhereFn });
  const updateFn = vi.fn().mockReturnValue({ set: updateSetFn });

  return {
    select: selectFn,
    insert: insertFn,
    update: updateFn,
  };
}

// ─── Service Factory ──────────────────────────────────────────────────────────

function buildService(options: {
  db?: ReturnType<typeof buildDbMock>;
  selectReturns?: unknown[];
  selectResolvers?: (() => unknown[])[];
  insertReturns?: ReturnType<typeof makeLeaveRequest>;
  updateReturns?: ReturnType<typeof makeLeaveRequest>;
} = {}) {
  const db = options.db ?? buildDbMock({
    selectReturns: options.selectReturns ?? [],
    selectResolvers: options.selectResolvers,
    insertReturns: options.insertReturns,
    updateReturns: options.updateReturns,
  });

  const service = new LeaveService(db as never);
  return { service, db };
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('LeaveService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ─── create ──────────────────────────────────────────────────────────────────

  describe('create', () => {
    const createInput = {
      type: LeaveType.ANNUAL,
      startDate: '2026-05-01',
      endDate: '2026-05-03',
      reason: 'Annual leave',
    };

    it('should create a leave request successfully when no overlap', async () => {
      const newLeave = makeLeaveRequest({
        ...createInput,
        status: LeaveStatus.PENDING,
      });
      const { service } = buildService({
        selectReturns: [],   // no overlapping leaves
        insertReturns: newLeave,
      });

      const result = await service.create('user-1', createInput);

      expect(result.type).toBe(LeaveType.ANNUAL);
      expect(result.status).toBe(LeaveStatus.PENDING);
      expect(result.startDate).toBe('2026-05-01');
    });

    it('should throw 409 when overlapping leave exists', async () => {
      const existingLeave = makeLeaveRequest({
        startDate: '2026-05-02',
        endDate: '2026-05-04',
        status: LeaveStatus.PENDING,
      });

      const { service } = buildService({
        selectReturns: [existingLeave],  // overlap found
      });

      await expect(
        service.create('user-1', createInput),
      ).rejects.toThrow(ConflictException);
    });

    it('should NOT throw when overlapping leave is rejected', async () => {
      // Rejected leaves don't count as overlapping (filtered by ne(status, REJECTED))
      // The mock returns empty to simulate the DB filtering out rejected leaves
      const newLeave = makeLeaveRequest({ ...createInput, status: LeaveStatus.PENDING });
      const { service } = buildService({
        selectReturns: [],  // DB filters rejected leaves, returns nothing
        insertReturns: newLeave,
      });

      const result = await service.create('user-1', createInput);
      expect(result.status).toBe(LeaveStatus.PENDING);
    });
  });

  // ─── approve ─────────────────────────────────────────────────────────────────

  describe('approve', () => {
    it('should approve a leave request', async () => {
      const pendingLeave = makeLeaveRequest({ id: 'leave-1', status: LeaveStatus.PENDING });
      const approvedLeave = makeLeaveRequest({
        id: 'leave-1',
        status: LeaveStatus.APPROVED,
        approvedBy: 'manager-1',
        approvedAt: new Date(),
      });

      // First select call is findById (returns the leave), update returns approved
      const { service } = buildService({
        selectReturns: [pendingLeave],
        updateReturns: approvedLeave,
      });

      const result = await service.approve('leave-1', 'manager-1');

      expect(result.status).toBe(LeaveStatus.APPROVED);
      expect(result.approvedBy).toBe('manager-1');
    });

    it('should throw 404 when leave not found', async () => {
      const { service } = buildService({
        selectReturns: [],  // not found
      });

      await expect(
        service.approve('nonexistent', 'manager-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── reject ──────────────────────────────────────────────────────────────────

  describe('reject', () => {
    it('should reject a leave request', async () => {
      const pendingLeave = makeLeaveRequest({ id: 'leave-1', status: LeaveStatus.PENDING });
      const rejectedLeave = makeLeaveRequest({
        id: 'leave-1',
        status: LeaveStatus.REJECTED,
        approvedBy: 'manager-1',
        approvedAt: new Date(),
      });

      const { service } = buildService({
        selectReturns: [pendingLeave],
        updateReturns: rejectedLeave,
      });

      const result = await service.reject('leave-1', 'manager-1');

      expect(result.status).toBe(LeaveStatus.REJECTED);
      expect(result.approvedBy).toBe('manager-1');
    });

    it('should throw 404 when leave not found on reject', async () => {
      const { service } = buildService({
        selectReturns: [],
      });

      await expect(
        service.reject('nonexistent', 'manager-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── getBalance ───────────────────────────────────────────────────────────────

  describe('getBalance', () => {
    it('should return correct balance when no leaves taken', async () => {
      const { service } = buildService({ selectReturns: [] });

      const balance = await service.getBalance('user-1', 2026);

      expect(balance.annual).toEqual({ total: 12, used: 0, remaining: 12 });
      expect(balance.sick).toEqual({ total: 5, used: 0, remaining: 5 });
      expect(balance.personal).toEqual({ total: 3, used: 0, remaining: 3 });
      expect(balance.unpaid).toEqual({ total: null, used: 0, remaining: null });
    });

    it('should correctly count used days and remaining balance', async () => {
      // 3-day annual leave: April 1-3 (inclusive) = 3 days
      const approvedLeaves = [
        makeLeaveRequest({
          type: LeaveType.ANNUAL,
          startDate: '2026-04-01',
          endDate: '2026-04-03',
          status: LeaveStatus.APPROVED,
        }),
        // 2-day sick leave
        makeLeaveRequest({
          id: 'leave-2',
          type: LeaveType.SICK,
          startDate: '2026-03-10',
          endDate: '2026-03-11',
          status: LeaveStatus.APPROVED,
        }),
      ];

      const { service } = buildService({ selectReturns: approvedLeaves });

      const balance = await service.getBalance('user-1', 2026);

      expect(balance.annual.used).toBe(3);
      expect(balance.annual.remaining).toBe(9);  // 12 - 3
      expect(balance.sick.used).toBe(2);
      expect(balance.sick.remaining).toBe(3);    // 5 - 2
      expect(balance.personal.used).toBe(0);
      expect(balance.personal.remaining).toBe(3);
    });

    it('should count single-day leave as 1 day', async () => {
      const approvedLeaves = [
        makeLeaveRequest({
          type: LeaveType.PERSONAL,
          startDate: '2026-06-15',
          endDate: '2026-06-15',
          status: LeaveStatus.APPROVED,
        }),
      ];

      const { service } = buildService({ selectReturns: approvedLeaves });

      const balance = await service.getBalance('user-1', 2026);

      expect(balance.personal.used).toBe(1);
      expect(balance.personal.remaining).toBe(2);
    });
  });

  // ─── findByUser ───────────────────────────────────────────────────────────────

  describe('findByUser', () => {
    it('should return paginated leave requests for a user', async () => {
      const leaves = [
        makeLeaveRequest({ id: 'leave-1', userId: 'user-1' }),
        makeLeaveRequest({ id: 'leave-2', userId: 'user-1' }),
      ];

      const { service } = buildService({ selectReturns: leaves });

      const result = await service.findByUser('user-1', { limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.hasMore).toBe(false);
      expect(result.meta.cursor).toBeNull();
    });

    it('should indicate hasMore when records exceed limit', async () => {
      const leaves = Array.from({ length: 3 }, (_, i) =>
        makeLeaveRequest({ id: `leave-${i}`, userId: 'user-1' }),
      );

      const { service } = buildService({ selectReturns: leaves });

      const result = await service.findByUser('user-1', { limit: 2 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.hasMore).toBe(true);
      expect(result.meta.cursor).not.toBeNull();
    });

    it('should return empty list when user has no leaves', async () => {
      const { service } = buildService({ selectReturns: [] });

      const result = await service.findByUser('user-1', { limit: 20 });

      expect(result.data).toHaveLength(0);
      expect(result.meta.hasMore).toBe(false);
    });

    it('should accept cursor for pagination', async () => {
      const leaves = [makeLeaveRequest({ id: 'leave-1', userId: 'user-1' })];
      const { service, db } = buildService({ selectReturns: leaves });

      const result = await service.findByUser('user-1', {
        cursor: new Date('2026-04-01T00:00:00Z').toISOString(),
        limit: 10,
      });

      expect(result.data).toBeDefined();
      expect(db.select).toHaveBeenCalled();
    });
  });
});
