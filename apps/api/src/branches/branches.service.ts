import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq, desc, lt, and } from 'drizzle-orm';
import { branches, branchWifiConfigs } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import { DATABASE_TOKEN } from '../database/database.providers';
import type {
  CreateBranchInput,
  UpdateBranchInput,
  AddWifiConfigInput,
} from '@smart-attendance/shared';

@Injectable()
export class BranchesService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  async create(input: CreateBranchInput) {
    const id = crypto.randomUUID();
    const now = new Date();

    const inserted = await this.db
      .insert(branches)
      .values({
        id,
        name: input.name,
        address: input.address,
        latitude: input.latitude,
        longitude: input.longitude,
        geofenceRadius: input.geofenceRadius,
        locationMethod: input.locationMethod,
        workSchedule: input.workSchedule,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return inserted[0];
  }

  async findAll(options: { cursor?: string; limit?: number }) {
    const limit = options.limit ?? 20;
    const fetchLimit = limit + 1;

    let query = this.db
      .select()
      .from(branches)
      .orderBy(desc(branches.createdAt))
      .limit(fetchLimit);

    if (options.cursor) {
      const cursorDate = new Date(options.cursor);
      query = this.db
        .select()
        .from(branches)
        .where(lt(branches.createdAt, cursorDate))
        .orderBy(desc(branches.createdAt))
        .limit(fetchLimit);
    }

    const rows = await query;
    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? data[data.length - 1].createdAt.toISOString() : null;

    return { data, meta: { cursor: nextCursor, hasMore } };
  }

  async findById(id: string) {
    const found = await this.db
      .select()
      .from(branches)
      .where(eq(branches.id, id))
      .limit(1);

    const branch = found[0];
    if (!branch) {
      throw new NotFoundException(`Branch with id "${id}" not found`);
    }
    return branch;
  }

  async update(id: string, input: UpdateBranchInput) {
    // Ensure exists first
    await this.findById(id);

    const updated = await this.db
      .update(branches)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(branches.id, id))
      .returning();

    return updated[0];
  }

  async delete(id: string) {
    // Ensure exists first
    await this.findById(id);

    await this.db.delete(branches).where(eq(branches.id, id));

    return { success: true };
  }

  // ─── WiFi Config ─────────────────────────────────────────────────────────────

  async addWifiConfig(branchId: string, input: AddWifiConfigInput) {
    // Ensure branch exists
    await this.findById(branchId);

    const id = crypto.randomUUID();
    const inserted = await this.db
      .insert(branchWifiConfigs)
      .values({
        id,
        branchId,
        ssid: input.ssid,
        bssid: input.bssid,
        createdAt: new Date(),
      })
      .returning();

    return inserted[0];
  }

  async removeWifiConfig(configId: string) {
    const found = await this.db
      .select()
      .from(branchWifiConfigs)
      .where(eq(branchWifiConfigs.id, configId))
      .limit(1);

    if (!found[0]) {
      throw new NotFoundException(`WiFi config with id "${configId}" not found`);
    }

    await this.db
      .delete(branchWifiConfigs)
      .where(eq(branchWifiConfigs.id, configId));

    return { success: true };
  }

  async getWifiConfigs(branchId: string) {
    // Ensure branch exists
    await this.findById(branchId);

    return this.db
      .select()
      .from(branchWifiConfigs)
      .where(eq(branchWifiConfigs.branchId, branchId));
  }

  // ─── Work Schedule ───────────────────────────────────────────────────────────

  async updateWorkSchedule(id: string, workSchedule: CreateBranchInput['workSchedule']) {
    await this.findById(id);

    const updated = await this.db
      .update(branches)
      .set({ workSchedule, updatedAt: new Date() })
      .where(eq(branches.id, id))
      .returning();

    return updated[0];
  }
}
