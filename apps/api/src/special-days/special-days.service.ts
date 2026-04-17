import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq, and, gte, lte, or } from 'drizzle-orm';
import { specialDays } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import { SpecialDayScope } from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';
import type {
  CreateSpecialDayInput,
  UpdateSpecialDayInput,
} from '@smart-attendance/shared';

@Injectable()
export class SpecialDaysService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  async create(input: CreateSpecialDayInput, createdBy: string) {
    const id = crypto.randomUUID();
    const now = new Date();

    const inserted = await this.db
      .insert(specialDays)
      .values({
        id,
        type: input.type,
        scope: input.scope,
        branchId: input.branchId ?? null,
        date: input.date,
        title: input.title,
        description: input.description ?? null,
        streakMode: input.streakMode ?? null,
        customSchedule: input.customSchedule ?? null,
        customLocation: input.customLocation ?? null,
        createdBy,
        createdAt: now,
      })
      .returning();

    return inserted[0];
  }

  async findByDateRange(
    startDate: string,
    endDate: string,
    branchId?: string,
  ) {
    // Always return system-scope days in range.
    // If branchId provided, also include branch-scope days for that branch.
    const conditions = [
      gte(specialDays.date, startDate),
      lte(specialDays.date, endDate),
    ];

    if (branchId) {
      const scopeCondition = or(
        eq(specialDays.scope, SpecialDayScope.SYSTEM),
        and(
          eq(specialDays.scope, SpecialDayScope.BRANCH),
          eq(specialDays.branchId, branchId),
        ),
      );
      return this.db
        .select()
        .from(specialDays)
        .where(and(...conditions, scopeCondition));
    }

    return this.db
      .select()
      .from(specialDays)
      .where(and(...conditions, eq(specialDays.scope, SpecialDayScope.SYSTEM)));
  }

  async findById(id: string) {
    const found = await this.db
      .select()
      .from(specialDays)
      .where(eq(specialDays.id, id))
      .limit(1);

    const day = found[0];
    if (!day) {
      throw new NotFoundException(`Special day with id "${id}" not found`);
    }
    return day;
  }

  async update(id: string, input: UpdateSpecialDayInput) {
    // Ensure exists first
    await this.findById(id);

    const updated = await this.db
      .update(specialDays)
      .set({ ...input })
      .where(eq(specialDays.id, id))
      .returning();

    return updated[0];
  }

  async delete(id: string) {
    // Ensure exists first
    await this.findById(id);

    await this.db.delete(specialDays).where(eq(specialDays.id, id));

    return { success: true };
  }

  /**
   * Get any special day for a given date that applies to this branch.
   * Matches system-scope days OR branch-scope days matching the provided branchId.
   * Used by the attendance module to determine if a day is special.
   */
  async getSpecialDayForDate(date: string, branchId: string) {
    const results = await this.db
      .select()
      .from(specialDays)
      .where(
        and(
          eq(specialDays.date, date),
          or(
            eq(specialDays.scope, SpecialDayScope.SYSTEM),
            and(
              eq(specialDays.scope, SpecialDayScope.BRANCH),
              eq(specialDays.branchId, branchId),
            ),
          ),
        ),
      )
      .limit(1);

    return results[0] ?? null;
  }
}
