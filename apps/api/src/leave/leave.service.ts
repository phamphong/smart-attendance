import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, gte, lte, ne, lt, desc } from 'drizzle-orm';
import { leaveRequests, user } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import { LeaveStatus, LeaveType } from '@smart-attendance/shared';
import type { CreateLeaveInput } from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';

const LEAVE_TOTALS: Record<LeaveType, number | null> = {
  [LeaveType.ANNUAL]: 12,
  [LeaveType.SICK]: 5,
  [LeaveType.PERSONAL]: 3,
  [LeaveType.UNPAID]: null, // unlimited
};

@Injectable()
export class LeaveService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  // ─── Create ───────────────────────────────────────────────────────────────────

  async create(userId: string, input: CreateLeaveInput) {
    // Check for overlapping leaves (same user, overlapping dates, status != rejected)
    const overlapping = await this.db
      .select()
      .from(leaveRequests)
      .where(
        and(
          eq(leaveRequests.userId, userId),
          ne(leaveRequests.status, LeaveStatus.REJECTED),
          lte(leaveRequests.startDate, input.endDate),
          gte(leaveRequests.endDate, input.startDate),
        ),
      )
      .limit(1);

    if (overlapping.length > 0) {
      throw new ConflictException({
        message: 'Leave request overlaps with an existing pending or approved leave.',
        error: 'LEAVE_OVERLAP',
      });
    }

    const id = crypto.randomUUID();
    const now = new Date();

    const inserted = await this.db
      .insert(leaveRequests)
      .values({
        id,
        userId,
        type: input.type,
        startDate: input.startDate,
        endDate: input.endDate,
        reason: input.reason ?? null,
        status: LeaveStatus.PENDING,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return inserted[0];
  }

  // ─── Find By User ─────────────────────────────────────────────────────────────

  async findByUser(
    userId: string,
    options: { status?: LeaveStatus; cursor?: string; limit?: number },
  ) {
    const limit = options.limit ?? 20;
    const fetchLimit = limit + 1;

    const conditions: ReturnType<typeof eq>[] = [eq(leaveRequests.userId, userId)];

    if (options.status) {
      conditions.push(eq(leaveRequests.status, options.status));
    }
    if (options.cursor) {
      conditions.push(lt(leaveRequests.createdAt, new Date(options.cursor)));
    }

    const rows = await this.db
      .select()
      .from(leaveRequests)
      .where(and(...conditions))
      .orderBy(desc(leaveRequests.createdAt))
      .limit(fetchLimit);

    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? data[data.length - 1].createdAt.toISOString() : null;

    return { data, meta: { cursor: nextCursor, hasMore } };
  }

  /**
   * List leaves across branches (admin) or scoped to a branch (manager).
   * Optional filter by status. Used by admin LeavePage.
   */
  async list(options: {
    branchId?: string;
    status?: LeaveStatus;
    cursor?: string;
    limit?: number;
  }) {
    const limit = options.limit ?? 50;
    const fetchLimit = limit + 1;

    const conditions: ReturnType<typeof eq>[] = [];
    if (options.branchId) {
      conditions.push(eq(user.branchId, options.branchId));
    }
    if (options.status) {
      conditions.push(eq(leaveRequests.status, options.status));
    }
    if (options.cursor) {
      conditions.push(lt(leaveRequests.createdAt, new Date(options.cursor)));
    }

    const baseQuery = this.db
      .select({ leave: leaveRequests })
      .from(leaveRequests)
      .innerJoin(user, eq(leaveRequests.userId, user.id))
      .$dynamic();

    const rows = await (conditions.length > 0
      ? baseQuery.where(and(...conditions)).orderBy(desc(leaveRequests.createdAt)).limit(fetchLimit)
      : baseQuery.orderBy(desc(leaveRequests.createdAt)).limit(fetchLimit));

    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? data[data.length - 1].leave.createdAt.toISOString() : null;

    return {
      data: data.map((r) => r.leave),
      meta: { cursor: nextCursor, hasMore },
    };
  }

  // ─── Find By Branch ───────────────────────────────────────────────────────────

  async findByBranch(
    branchId: string,
    options: { status?: LeaveStatus; cursor?: string; limit?: number },
  ) {
    const limit = options.limit ?? 20;
    const fetchLimit = limit + 1;

    const conditions: ReturnType<typeof eq>[] = [eq(user.branchId, branchId)];

    if (options.status) {
      conditions.push(eq(leaveRequests.status, options.status));
    }
    if (options.cursor) {
      conditions.push(lt(leaveRequests.createdAt, new Date(options.cursor)));
    }

    const rows = await this.db
      .select({ leave: leaveRequests })
      .from(leaveRequests)
      .innerJoin(user, eq(leaveRequests.userId, user.id))
      .where(and(...conditions))
      .orderBy(desc(leaveRequests.createdAt))
      .limit(fetchLimit);

    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? data[data.length - 1].leave.createdAt.toISOString() : null;

    return {
      data: data.map((r) => r.leave),
      meta: { cursor: nextCursor, hasMore },
    };
  }

  // ─── Find By Id ───────────────────────────────────────────────────────────────

  async findById(id: string) {
    const found = await this.db
      .select()
      .from(leaveRequests)
      .where(eq(leaveRequests.id, id))
      .limit(1);

    const row = found[0];
    if (!row) {
      throw new NotFoundException(`Leave request with id "${id}" not found`);
    }
    return row;
  }

  // ─── Approve ──────────────────────────────────────────────────────────────────

  async approve(id: string, approvedBy: string) {
    await this.findById(id);

    const now = new Date();
    const updated = await this.db
      .update(leaveRequests)
      .set({
        status: LeaveStatus.APPROVED,
        approvedBy,
        approvedAt: now,
        updatedAt: now,
      })
      .where(eq(leaveRequests.id, id))
      .returning();

    return updated[0];
  }

  // ─── Reject ───────────────────────────────────────────────────────────────────

  async reject(id: string, approvedBy: string) {
    await this.findById(id);

    const now = new Date();
    const updated = await this.db
      .update(leaveRequests)
      .set({
        status: LeaveStatus.REJECTED,
        approvedBy,
        approvedAt: now,
        updatedAt: now,
      })
      .where(eq(leaveRequests.id, id))
      .returning();

    return updated[0];
  }

  // ─── Get Balance ──────────────────────────────────────────────────────────────

  async getBalance(userId: string, year: number) {
    const startOfYear = `${year}-01-01`;
    const endOfYear = `${year}-12-31`;

    const approvedLeaves = await this.db
      .select()
      .from(leaveRequests)
      .where(
        and(
          eq(leaveRequests.userId, userId),
          eq(leaveRequests.status, LeaveStatus.APPROVED),
          gte(leaveRequests.startDate, startOfYear),
          lte(leaveRequests.endDate, endOfYear),
        ),
      )
      .limit(1000);

    const usedByType: Record<LeaveType, number> = {
      [LeaveType.ANNUAL]: 0,
      [LeaveType.SICK]: 0,
      [LeaveType.PERSONAL]: 0,
      [LeaveType.UNPAID]: 0,
    };

    for (const leave of approvedLeaves) {
      const start = new Date(leave.startDate);
      const end = new Date(leave.endDate);
      const days = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      usedByType[leave.type as LeaveType] += days;
    }

    return {
      annual: {
        total: LEAVE_TOTALS[LeaveType.ANNUAL]!,
        used: usedByType[LeaveType.ANNUAL],
        remaining: LEAVE_TOTALS[LeaveType.ANNUAL]! - usedByType[LeaveType.ANNUAL],
      },
      sick: {
        total: LEAVE_TOTALS[LeaveType.SICK]!,
        used: usedByType[LeaveType.SICK],
        remaining: LEAVE_TOTALS[LeaveType.SICK]! - usedByType[LeaveType.SICK],
      },
      personal: {
        total: LEAVE_TOTALS[LeaveType.PERSONAL]!,
        used: usedByType[LeaveType.PERSONAL],
        remaining: LEAVE_TOTALS[LeaveType.PERSONAL]! - usedByType[LeaveType.PERSONAL],
      },
      unpaid: {
        total: null,
        used: usedByType[LeaveType.UNPAID],
        remaining: null,
      },
    };
  }
}
