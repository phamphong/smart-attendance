import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, lt } from 'drizzle-orm';
import { reportSchedules } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import { ReportPeriodType } from '@smart-attendance/shared';
import type {
  CreateReportScheduleInput,
  UpdateReportScheduleInput,
} from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';

@Injectable()
export class ReportScheduleService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  // ─── Create ───────────────────────────────────────────────────────────────────

  async create(input: CreateReportScheduleInput, createdBy: string) {
    const cronExpression = this.generateCronExpression(
      input.periodType,
      input.cutoffConfig,
    );

    const id = crypto.randomUUID();
    const now = new Date();

    const inserted = await this.db
      .insert(reportSchedules)
      .values({
        id,
        name: input.name,
        periodType: input.periodType,
        cutoffConfig: input.cutoffConfig,
        cronExpression,
        format: input.format,
        recipients: input.recipients,
        branchId: input.branchId ?? null,
        isActive: true,
        createdBy,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return inserted[0];
  }

  // ─── Find All ─────────────────────────────────────────────────────────────────

  async findAll(options: {
    branchId?: string;
    isActive?: boolean;
    cursor?: string;
    limit?: number;
  }) {
    const limit = options.limit ?? 20;
    const fetchLimit = limit + 1;

    const conditions: ReturnType<typeof eq>[] = [];

    if (options.branchId !== undefined) {
      conditions.push(eq(reportSchedules.branchId, options.branchId));
    }
    if (options.isActive !== undefined) {
      conditions.push(eq(reportSchedules.isActive, options.isActive));
    }
    if (options.cursor) {
      conditions.push(lt(reportSchedules.createdAt, new Date(options.cursor)));
    }

    const rows = await this.db
      .select()
      .from(reportSchedules)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(reportSchedules.createdAt)
      .limit(fetchLimit);

    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? data[data.length - 1].createdAt.toISOString() : null;

    return { data, meta: { cursor: nextCursor, hasMore } };
  }

  // ─── Find By Id ───────────────────────────────────────────────────────────────

  async findById(id: string) {
    const found = await this.db
      .select()
      .from(reportSchedules)
      .where(eq(reportSchedules.id, id))
      .limit(1);

    const row = found[0];
    if (!row) {
      throw new NotFoundException(`Report schedule with id "${id}" not found`);
    }
    return row;
  }

  // ─── Update ───────────────────────────────────────────────────────────────────

  async update(id: string, input: UpdateReportScheduleInput) {
    await this.findById(id);

    const now = new Date();
    const updateData: Record<string, unknown> = { updatedAt: now };

    if (input.name !== undefined) updateData.name = input.name;
    if (input.periodType !== undefined) updateData.periodType = input.periodType;
    if (input.cutoffConfig !== undefined) updateData.cutoffConfig = input.cutoffConfig;
    if (input.format !== undefined) updateData.format = input.format;
    if (input.recipients !== undefined) updateData.recipients = input.recipients;
    if (input.branchId !== undefined) updateData.branchId = input.branchId;

    // Regenerate cron if periodType or cutoffConfig changed
    if (input.periodType !== undefined || input.cutoffConfig !== undefined) {
      const existing = await this.findById(id);
      const periodType = input.periodType ?? existing.periodType;
      const cutoffConfig = input.cutoffConfig ?? existing.cutoffConfig;
      updateData.cronExpression = this.generateCronExpression(periodType, cutoffConfig);
    }

    const updated = await this.db
      .update(reportSchedules)
      .set(updateData)
      .where(eq(reportSchedules.id, id))
      .returning();

    return updated[0];
  }

  // ─── Delete ───────────────────────────────────────────────────────────────────

  async delete(id: string) {
    await this.findById(id);

    await this.db
      .delete(reportSchedules)
      .where(eq(reportSchedules.id, id));

    return { success: true };
  }

  // ─── Generate Cron Expression ─────────────────────────────────────────────────

  generateCronExpression(
    periodType: ReportPeriodType,
    cutoffConfig: { day?: number | 'last'; day_of_week?: string; time: string },
  ): string {
    const [hours, minutes] = cutoffConfig.time.split(':').map(Number);

    switch (periodType) {
      case ReportPeriodType.WEEKLY: {
        // day_of_week: 'monday', 'tuesday', etc.
        const dayMap: Record<string, number> = {
          sunday: 0,
          monday: 1,
          tuesday: 2,
          wednesday: 3,
          thursday: 4,
          friday: 5,
          saturday: 6,
        };
        const dowName = cutoffConfig.day_of_week?.toLowerCase() ?? 'monday';
        const dow = dayMap[dowName] ?? 1;
        return `${minutes} ${hours} * * ${dow}`;
      }

      case ReportPeriodType.MONTHLY: {
        if (cutoffConfig.day === 'last') {
          // Last day of month — use L in some cron implementations; fallback to day 28
          return `${minutes} ${hours} L * *`;
        }
        const day = cutoffConfig.day ?? 1;
        return `${minutes} ${hours} ${day} * *`;
      }

      case ReportPeriodType.QUARTERLY: {
        // Run on 1st day of each quarter: Jan, Apr, Jul, Oct
        const day = cutoffConfig.day ?? 1;
        return `${minutes} ${hours} ${day} 1,4,7,10 *`;
      }

      case ReportPeriodType.YEARLY: {
        const day = cutoffConfig.day ?? 1;
        // Run on specified day of January each year
        return `${minutes} ${hours} ${day} 1 *`;
      }

      default:
        return `${minutes} ${hours} 1 * *`;
    }
  }
}
