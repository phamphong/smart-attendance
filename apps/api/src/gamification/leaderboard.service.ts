import { Inject, Injectable } from '@nestjs/common';
import { eq, and, isNull } from 'drizzle-orm';
import { user, branches, leaderboardCache } from '@smart-attendance/db';
import type { Database, UserRanking } from '@smart-attendance/db';
import { UserRole } from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';
import { StreakService } from './streak.service';

// ─── Period Helpers ──────────────────────────────────────────────────────────

/** Get ISO week number (1-based) */
function getISOWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/** Generate "YYYY-MM" for current month */
export function currentMonthPeriod(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** Generate "YYYY-WNN" for current week */
export function currentWeekPeriod(date = new Date()): string {
  const y = date.getFullYear();
  const w = String(getISOWeek(date)).padStart(2, '0');
  return `${y}-W${w}`;
}

// ─── Service ─────────────────────────────────────────────────────────────────

@Injectable()
export class LeaderboardService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly streakService: StreakService,
  ) {}

  // ─── Branch Leaderboard ──────────────────────────────────────────────────────

  async calculateBranchLeaderboard(branchId: string, period: string): Promise<UserRanking[]> {
    // 1. Get all active employees in this branch
    const employees = await this.db
      .select()
      .from(user)
      .where(
        and(
          eq(user.branchId, branchId),
          eq(user.role, UserRole.EMPLOYEE),
          eq(user.status, 'active'),
        ),
      );

    // 2. For each employee, calculate streak and score
    const rankings: UserRanking[] = await Promise.all(
      employees.map(async (emp) => {
        const streak = await this.streakService.calculateStreak(emp.id, branchId);
        const score = streak.onTimeStreak * 3 + streak.fullTimeStreak * 5;
        return {
          userId: emp.id,
          onTimeStreak: streak.onTimeStreak,
          fullTimeStreak: streak.fullTimeStreak,
          score,
        };
      }),
    );

    // 3. Sort by score descending
    rankings.sort((a, b) => b.score - a.score);

    // 4. Upsert into leaderboardCache
    const cacheId = `branch:${branchId}:${period}`;
    const existing = await this.db
      .select()
      .from(leaderboardCache)
      .where(
        and(
          eq(leaderboardCache.branchId, branchId),
          eq(leaderboardCache.period, period),
        ),
      )
      .then((r) => r[0]);

    if (existing) {
      await this.db
        .update(leaderboardCache)
        .set({ userRankings: rankings, updatedAt: new Date() })
        .where(eq(leaderboardCache.id, existing.id));
    } else {
      await this.db.insert(leaderboardCache).values({
        id: cacheId,
        branchId,
        period,
        userRankings: rankings,
        branchScore: null,
        updatedAt: new Date(),
      });
    }

    return rankings;
  }

  async getBranchLeaderboard(branchId: string, period: string): Promise<UserRanking[]> {
    const cached = await this.db
      .select()
      .from(leaderboardCache)
      .where(
        and(
          eq(leaderboardCache.branchId, branchId),
          eq(leaderboardCache.period, period),
        ),
      )
      .then((r) => r[0]);

    if (cached) {
      return cached.userRankings;
    }

    // Not cached — calculate and cache
    return this.calculateBranchLeaderboard(branchId, period);
  }

  // ─── System Leaderboard ──────────────────────────────────────────────────────

  async calculateSystemLeaderboard(
    period: string,
  ): Promise<{ branchId: string; branchName: string; branchScore: number }[]> {
    // 1. Get all branches
    const allBranches = await this.db.select().from(branches);

    // 2. For each branch, calculate average employee score
    const branchRankings = await Promise.all(
      allBranches.map(async (branch) => {
        const rankings = await this.calculateBranchLeaderboard(branch.id, period);
        const branchScore =
          rankings.length > 0
            ? rankings.reduce((sum, r) => sum + r.score, 0) / rankings.length
            : 0;

        // Upsert system cache entry for this branch
        const cacheId = `system:${branch.id}:${period}`;
        const existing = await this.db
          .select()
          .from(leaderboardCache)
          .where(eq(leaderboardCache.id, cacheId))
          .then((r) => r[0]);

        if (existing) {
          await this.db
            .update(leaderboardCache)
            .set({ branchScore, updatedAt: new Date() })
            .where(eq(leaderboardCache.id, cacheId));
        } else {
          await this.db.insert(leaderboardCache).values({
            id: cacheId,
            branchId: null,
            period,
            userRankings: [],
            branchScore,
            updatedAt: new Date(),
          });
        }

        return { branchId: branch.id, branchName: branch.name, branchScore };
      }),
    );

    // 3. Sort by branchScore descending
    branchRankings.sort((a, b) => b.branchScore - a.branchScore);

    return branchRankings;
  }

  async getSystemLeaderboard(
    period: string,
  ): Promise<{ branchId: string; branchName: string; branchScore: number }[]> {
    // Check if system cache entries exist for this period
    const cachedEntries = await this.db
      .select()
      .from(leaderboardCache)
      .where(
        and(
          isNull(leaderboardCache.branchId),
          eq(leaderboardCache.period, period),
        ),
      );

    if (cachedEntries.length > 0) {
      // We need branch names — join with branches
      const allBranches = await this.db.select().from(branches);
      const branchMap = new Map(allBranches.map((b) => [b.id, b.name]));

      return cachedEntries
        .filter((entry) => entry.branchScore !== null)
        .map((entry) => ({
          branchId: entry.id.replace(`system:`, '').replace(`:${period}`, ''),
          branchName: branchMap.get(entry.id.replace(`system:`, '').replace(`:${period}`, '')) ?? '',
          branchScore: entry.branchScore ?? 0,
        }))
        .sort((a, b) => b.branchScore - a.branchScore);
    }

    // Not cached — calculate
    return this.calculateSystemLeaderboard(period);
  }

  // ─── Refresh All ─────────────────────────────────────────────────────────────

  async refreshAll(): Promise<void> {
    const period = currentMonthPeriod();
    await this.calculateSystemLeaderboard(period);
  }
}
