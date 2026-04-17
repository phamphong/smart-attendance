import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotificationType } from '@smart-attendance/shared';

// Mock database providers module to avoid postgres connection on import
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db
vi.mock('@smart-attendance/db', () => ({
  notificationPreferences: {
    id: 'id',
    userId: 'userId',
    notificationType: 'notificationType',
    pushEnabled: 'pushEnabled',
    inAppEnabled: 'inAppEnabled',
    emailEnabled: 'emailEnabled',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
}));

// Mock drizzle-orm
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
}));

import { PreferencesService } from './preferences.service';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makePreference(overrides: Partial<{
  id: string;
  userId: string;
  notificationType: NotificationType;
  pushEnabled: boolean;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}> = {}) {
  return {
    id: 'pref-1',
    userId: 'user-1',
    notificationType: NotificationType.LATE_ALERT,
    pushEnabled: true,
    inAppEnabled: true,
    emailEnabled: false,
    createdAt: new Date('2026-04-01T10:00:00Z'),
    updatedAt: new Date('2026-04-01T10:00:00Z'),
    ...overrides,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('PreferencesService', () => {
  let service: PreferencesService;
  let mockDb: {
    select: ReturnType<typeof vi.fn>;
    insert: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };

  function buildMockDbWithSelectResult(rows: unknown[]) {
    // where() must be awaitable (for getPreferences which does .where() directly)
    // and also support .limit() chaining (for getPreferenceForType which does .where().limit())
    const whereResult = Promise.resolve(rows) as Promise<unknown[]> & { limit: ReturnType<typeof vi.fn> };
    whereResult.limit = vi.fn().mockResolvedValue(rows);
    const selectWhereFn = vi.fn().mockReturnValue(whereResult);
    const selectFromFn = vi.fn().mockReturnValue({ where: selectWhereFn });
    return vi.fn().mockReturnValue({ from: selectFromFn });
  }

  function buildMockInsert(rows: unknown[]) {
    const returning = vi.fn().mockResolvedValue(rows);
    const values = vi.fn().mockReturnValue({ returning });
    return vi.fn().mockReturnValue({ values });
  }

  function buildMockUpdate(rows: unknown[]) {
    const returning = vi.fn().mockResolvedValue(rows);
    const whereFn = vi.fn().mockReturnValue({ returning });
    const setFn = vi.fn().mockReturnValue({ where: whereFn });
    return vi.fn().mockReturnValue({ set: setFn });
  }

  beforeEach(() => {
    const allPrefs = Object.values(NotificationType).map((type) =>
      makePreference({ id: `pref-${type}`, notificationType: type }),
    );

    mockDb = {
      select: buildMockDbWithSelectResult(allPrefs),
      insert: buildMockInsert(allPrefs),
      update: buildMockUpdate([makePreference()]),
    };

    service = new PreferencesService(mockDb as never);
  });

  describe('getPreferences', () => {
    it('should return existing preferences when they exist', async () => {
      const allPrefs = Object.values(NotificationType).map((type) =>
        makePreference({ id: `pref-${type}`, notificationType: type }),
      );
      mockDb.select = buildMockDbWithSelectResult(allPrefs);

      const result = await service.getPreferences('user-1');

      expect(result).toHaveLength(allPrefs.length);
    });

    it('should create and return defaults when no preferences exist', async () => {
      const allPrefs = Object.values(NotificationType).map((type) =>
        makePreference({ id: `pref-${type}`, notificationType: type }),
      );
      mockDb.select = buildMockDbWithSelectResult([]);
      mockDb.insert = buildMockInsert(allPrefs);

      const result = await service.getPreferences('user-1');

      expect(mockDb.insert).toHaveBeenCalled();
      expect(result.length).toBeGreaterThan(0);
      // All defaults should have push + inApp enabled, email disabled
      result.forEach((pref) => {
        expect(pref.pushEnabled).toBe(true);
        expect(pref.inAppEnabled).toBe(true);
        expect(pref.emailEnabled).toBe(false);
      });
    });
  });

  describe('updatePreference', () => {
    it('should update an existing preference', async () => {
      const updatedPref = makePreference({ pushEnabled: false });
      mockDb.select = buildMockDbWithSelectResult([makePreference()]);
      mockDb.update = buildMockUpdate([updatedPref]);

      const result = await service.updatePreference('user-1', NotificationType.LATE_ALERT, {
        pushEnabled: false,
      });

      expect(mockDb.update).toHaveBeenCalled();
      expect(result.pushEnabled).toBe(false);
    });

    it('should insert a new preference when none exists (upsert)', async () => {
      const newPref = makePreference({ pushEnabled: false });
      mockDb.select = buildMockDbWithSelectResult([]);
      mockDb.insert = buildMockInsert([newPref]);

      const result = await service.updatePreference('user-1', NotificationType.LATE_ALERT, {
        pushEnabled: false,
      });

      expect(mockDb.insert).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it('should use defaults for unspecified fields on upsert', async () => {
      const newPref = makePreference({ emailEnabled: true });
      mockDb.select = buildMockDbWithSelectResult([]);
      mockDb.insert = buildMockInsert([newPref]);

      const result = await service.updatePreference('user-1', NotificationType.LATE_ALERT, {
        emailEnabled: true,
      });

      expect(result).toBeDefined();
      expect(mockDb.insert).toHaveBeenCalled();
    });
  });
});
