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

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('BadgesService', () => {
  let service: BadgesService;
  let mockStreakService: { calculateStreak: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockStreakService = {
      calculateStreak: vi.fn(),
    };
    service = new BadgesService(mockStreakService as unknown as StreakService);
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
    mockStreakService.calculateStreak.mockResolvedValue({
      onTimeStreak: 0,
      fullTimeStreak: 0,
    });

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
});
