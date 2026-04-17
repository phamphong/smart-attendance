import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq, desc, lt, and, inArray } from 'drizzle-orm';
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

    const baseQuery = this.db.select().from(branches).$dynamic();
    const rows = await (options.cursor
      ? baseQuery
          .where(lt(branches.createdAt, new Date(options.cursor)))
          .orderBy(desc(branches.createdAt))
          .limit(fetchLimit)
      : baseQuery.orderBy(desc(branches.createdAt)).limit(fetchLimit));

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? page[page.length - 1].createdAt.toISOString() : null;

    // Hydrate wifiConfigs for each branch (single IN query).
    const ids = page.map((b) => b.id);
    const wifiRows = ids.length
      ? await this.db
          .select()
          .from(branchWifiConfigs)
          .where(inArray(branchWifiConfigs.branchId, ids))
      : [];
    const wifiByBranch = new Map<string, typeof wifiRows>();
    for (const w of wifiRows) {
      const list = wifiByBranch.get(w.branchId) ?? [];
      list.push(w);
      wifiByBranch.set(w.branchId, list);
    }

    const data = page.map((b) => ({
      ...b,
      wifiConfigs: wifiByBranch.get(b.id) ?? [],
    }));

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

    const wifiConfigs = await this.db
      .select()
      .from(branchWifiConfigs)
      .where(eq(branchWifiConfigs.branchId, id));

    return { ...branch, wifiConfigs };
  }

  async update(id: string, input: UpdateBranchInput) {
    await this.findById(id);

    // Pull wifiConfigs out so we don't try to write them into the branches row.
    const { wifiConfigs, ...branchFields } = input;

    const updated = await this.db
      .update(branches)
      .set({ ...branchFields, updatedAt: new Date() })
      .where(eq(branches.id, id))
      .returning();

    // If caller provided wifiConfigs, sync them: insert new, delete missing.
    if (wifiConfigs) {
      const existing = await this.db
        .select()
        .from(branchWifiConfigs)
        .where(eq(branchWifiConfigs.branchId, id));

      const existingById = new Map(existing.map((w) => [w.id, w]));
      const incomingIds = new Set(
        wifiConfigs.filter((w) => w.id).map((w) => w.id!),
      );

      // Delete rows that are no longer in the incoming list
      for (const row of existing) {
        if (!incomingIds.has(row.id)) {
          await this.db
            .delete(branchWifiConfigs)
            .where(eq(branchWifiConfigs.id, row.id));
        }
      }

      // Insert rows without an id (new entries)
      for (const w of wifiConfigs) {
        if (w.id && existingById.has(w.id)) continue; // already exists; skip (no update path for now)
        await this.db.insert(branchWifiConfigs).values({
          id: w.id ?? crypto.randomUUID(),
          branchId: id,
          ssid: w.ssid,
          bssid: w.bssid,
        });
      }
    }

    // Return the hydrated branch (with the now-synced wifi configs)
    return this.findById(id);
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
