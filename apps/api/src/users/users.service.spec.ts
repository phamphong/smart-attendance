import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { UserRole } from '@smart-attendance/shared';

// Mock the database providers module to avoid postgres connection on import
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db
vi.mock('@smart-attendance/db', () => ({
  user: {
    id: 'id',
    name: 'name',
    email: 'email',
    emailVerified: 'emailVerified',
    image: 'image',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
    role: 'role',
    branchId: 'branchId',
    employeeCode: 'employeeCode',
    status: 'status',
  },
}));

// Mock drizzle-orm operators
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
  desc: vi.fn((field: unknown) => ({ field, type: 'desc' })),
  lt: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lt' })),
  gte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'gte' })),
  lte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lte' })),
  isNull: vi.fn((field: unknown) => ({ field, type: 'isNull' })),
}));

import { UsersService } from './users.service';

// ─── Mock Data Helpers ─────────────────────────────────────────────────────────

function makeUser(overrides: Partial<{
  id: string;
  name: string;
  email: string;
  role: UserRole;
  branchId: string | null;
  status: string;
  employeeCode: string | null;
}> = {}) {
  return {
    id: 'user-1',
    name: 'Alice',
    email: 'alice@example.com',
    emailVerified: true,
    image: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    role: UserRole.EMPLOYEE,
    branchId: 'branch-1',
    status: 'active',
    employeeCode: 'EMP001',
    ...overrides,
  };
}

// ─── DB Mock Builder ───────────────────────────────────────────────────────────

function buildDbMock(options: {
  selectRows?: ReturnType<typeof makeUser>[];
  updateReturns?: ReturnType<typeof makeUser>;
} = {}) {
  const { selectRows = [], updateReturns } = options;

  const limitFn = vi.fn().mockResolvedValue(selectRows);
  const orderByFn = vi.fn().mockReturnValue({ limit: limitFn });
  const whereFn = vi.fn().mockReturnValue({ limit: limitFn, orderBy: orderByFn });
  const fromFn = vi.fn().mockReturnValue({ where: whereFn, orderBy: orderByFn, limit: limitFn });
  const selectFn = vi.fn().mockReturnValue({ from: fromFn });

  const updateReturningFn = vi.fn().mockResolvedValue(updateReturns ? [updateReturns] : []);
  const updateWhereFn = vi.fn().mockReturnValue({ returning: updateReturningFn });
  const updateSetFn = vi.fn().mockReturnValue({ where: updateWhereFn });
  const updateFn = vi.fn().mockReturnValue({ set: updateSetFn });

  return {
    select: selectFn,
    update: updateFn,
    insert: vi.fn(),
    delete: vi.fn(),
  };
}

function buildService(db: ReturnType<typeof buildDbMock>) {
  return new UsersService(db as never);
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('UsersService', () => {

  // ─── findAll ─────────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('should return paginated users without filters', async () => {
      const users = [makeUser({ id: 'user-1' }), makeUser({ id: 'user-2' })];
      const db = buildDbMock({ selectRows: users });
      const service = buildService(db);

      const result = await service.findAll({ limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.hasMore).toBe(false);
      expect(result.meta.cursor).toBeNull();
    });

    it('should indicate hasMore when result exceeds limit', async () => {
      const users = Array.from({ length: 3 }, (_, i) => makeUser({ id: `user-${i}` }));
      const db = buildDbMock({ selectRows: users });
      const service = buildService(db);

      const result = await service.findAll({ limit: 2 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.hasMore).toBe(true);
      expect(result.meta.cursor).not.toBeNull();
    });

    it('should filter by branchId', async () => {
      const users = [makeUser({ branchId: 'branch-1' })];
      const db = buildDbMock({ selectRows: users });
      const service = buildService(db);

      const result = await service.findAll({ branchId: 'branch-1', limit: 20 });

      expect(result.data).toHaveLength(1);
      expect(db.select).toHaveBeenCalled();
    });

    it('should filter by role', async () => {
      const users = [makeUser({ role: UserRole.MANAGER })];
      const db = buildDbMock({ selectRows: users });
      const service = buildService(db);

      const result = await service.findAll({ role: UserRole.MANAGER, limit: 20 });

      expect(result.data).toHaveLength(1);
    });

    it('should filter by status', async () => {
      const users = [makeUser({ status: 'inactive' })];
      const db = buildDbMock({ selectRows: users });
      const service = buildService(db);

      const result = await service.findAll({ status: 'inactive', limit: 20 });

      expect(result.data).toHaveLength(1);
    });

    it('should return empty list when no users found', async () => {
      const db = buildDbMock({ selectRows: [] });
      const service = buildService(db);

      const result = await service.findAll({});

      expect(result.data).toHaveLength(0);
      expect(result.meta.hasMore).toBe(false);
    });

    it('should support cursor-based pagination', async () => {
      const users = [makeUser({ id: 'user-1' })];
      const db = buildDbMock({ selectRows: users });
      const service = buildService(db);

      const result = await service.findAll({
        cursor: new Date('2026-04-10T00:00:00Z').toISOString(),
        limit: 10,
      });

      expect(result.data).toBeDefined();
      expect(db.select).toHaveBeenCalled();
    });
  });

  // ─── findById ────────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should return the user when found', async () => {
      const u = makeUser({ id: 'user-1' });
      const db = buildDbMock({ selectRows: [u] });
      const service = buildService(db);

      const result = await service.findById('user-1');

      expect(result.id).toBe('user-1');
      expect(result.name).toBe('Alice');
    });

    it('should throw NotFoundException when user does not exist', async () => {
      const db = buildDbMock({ selectRows: [] });
      const service = buildService(db);

      await expect(service.findById('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  // ─── update ──────────────────────────────────────────────────────────────────

  describe('update', () => {
    it('should update user fields and return updated user', async () => {
      const existingUser = makeUser();
      const updatedUser = makeUser({ name: 'Alice Updated', role: UserRole.MANAGER });

      const db = buildDbMock({ selectRows: [existingUser], updateReturns: updatedUser });
      const service = buildService(db);

      const result = await service.update('user-1', {
        name: 'Alice Updated',
        role: UserRole.MANAGER,
      });

      expect(result.name).toBe('Alice Updated');
      expect(result.role).toBe(UserRole.MANAGER);
    });

    it('should throw NotFoundException when updating nonexistent user', async () => {
      const db = buildDbMock({ selectRows: [] });
      const service = buildService(db);

      await expect(
        service.update('nonexistent', { name: 'Ghost' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should call db.update with the provided fields plus updatedAt', async () => {
      const existingUser = makeUser();
      const updatedUser = makeUser({ status: 'inactive' });
      const db = buildDbMock({ selectRows: [existingUser], updateReturns: updatedUser });
      const service = buildService(db);

      await service.update('user-1', { status: 'inactive' });

      expect(db.update).toHaveBeenCalled();
      const setCall = (db.update as ReturnType<typeof vi.fn>).mock.results[0].value;
      expect(setCall.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'inactive', updatedAt: expect.any(Date) }),
      );
    });
  });
});
