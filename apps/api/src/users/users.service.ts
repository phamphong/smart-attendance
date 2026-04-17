import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, desc, lt } from 'drizzle-orm';
import { user } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import type { UserRole } from '@smart-attendance/shared';
import type { UpdateUserInput } from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';

@Injectable()
export class UsersService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  async findAll(options: {
    branchId?: string;
    role?: UserRole;
    status?: string;
    cursor?: string;
    limit?: number;
  }) {
    const limit = options.limit ?? 20;
    const fetchLimit = limit + 1;

    const conditions: ReturnType<typeof eq>[] = [];

    if (options.branchId) {
      conditions.push(eq(user.branchId, options.branchId));
    }
    if (options.role) {
      conditions.push(eq(user.role, options.role));
    }
    if (options.status) {
      conditions.push(eq(user.status, options.status));
    }
    if (options.cursor) {
      conditions.push(lt(user.createdAt, new Date(options.cursor)));
    }

    const query = conditions.length > 0
      ? this.db
          .select()
          .from(user)
          .where(and(...conditions))
          .orderBy(desc(user.createdAt))
          .limit(fetchLimit)
      : this.db
          .select()
          .from(user)
          .orderBy(desc(user.createdAt))
          .limit(fetchLimit);

    const rows = await query;
    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? data[data.length - 1].createdAt.toISOString() : null;

    return { data, meta: { cursor: nextCursor, hasMore } };
  }

  async findById(id: string) {
    const found = await this.db
      .select()
      .from(user)
      .where(eq(user.id, id))
      .limit(1);

    const found0 = found[0];
    if (!found0) {
      throw new NotFoundException(`User with id "${id}" not found`);
    }
    return found0;
  }

  async update(id: string, input: UpdateUserInput) {
    // Ensure user exists
    await this.findById(id);

    const updated = await this.db
      .update(user)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(user.id, id))
      .returning();

    return updated[0];
  }
}
