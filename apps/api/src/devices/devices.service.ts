import { Inject, Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { devices } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import { DATABASE_TOKEN } from '../../database/database.providers';
import type { BindDeviceInput } from '@smart-attendance/shared';

@Injectable()
export class DevicesService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  async bindDevice(userId: string, input: BindDeviceInput) {
    const { deviceFingerprint, deviceName, platform } = input;

    // Find active device for user
    const existing = await this.db
      .select()
      .from(devices)
      .where(and(eq(devices.userId, userId), eq(devices.isActive, true)))
      .limit(1);

    const activeDevice = existing[0];

    if (activeDevice) {
      // Same fingerprint → return existing without change
      if (activeDevice.deviceFingerprint === deviceFingerprint) {
        return activeDevice;
      }

      // Different device → check cooldown: lastChangeAt + 3 days > now
      const cooldownMs = 3 * 24 * 60 * 60 * 1000;
      const cooldownEnd = new Date(activeDevice.lastChangeAt.getTime() + cooldownMs);
      const now = new Date();

      if (cooldownEnd > now) {
        throw new ConflictException({
          message: 'Device change is on cooldown. Please wait 3 days before binding a new device.',
          error: 'DEVICE_COOLDOWN',
          cooldownEnd,
        });
      }

      // Cooldown passed → deactivate old device
      const now2 = new Date();
      await this.db
        .update(devices)
        .set({ isActive: false, lastChangeAt: now2 })
        .where(eq(devices.id, activeDevice.id));
    }

    // Bind new device
    const id = `device-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date();

    const inserted = await this.db
      .insert(devices)
      .values({
        id,
        userId,
        deviceFingerprint,
        deviceName,
        platform,
        isActive: true,
        boundAt: now,
        lastChangeAt: now,
      })
      .returning();

    return inserted[0];
  }

  async unbindDevice(deviceId: string, requesterId: string) {
    // Find device by id + isActive = true
    const found = await this.db
      .select()
      .from(devices)
      .where(and(eq(devices.id, deviceId), eq(devices.isActive, true)))
      .limit(1);

    const device = found[0];

    if (!device) {
      throw new NotFoundException('Device not found or already inactive');
    }

    // Set isActive = false, update lastChangeAt
    const updated = await this.db
      .update(devices)
      .set({ isActive: false, lastChangeAt: new Date() })
      .where(eq(devices.id, deviceId))
      .returning();

    return updated[0];
  }

  async getActiveDevice(userId: string) {
    const found = await this.db
      .select()
      .from(devices)
      .where(and(eq(devices.userId, userId), eq(devices.isActive, true)))
      .limit(1);

    return found[0] ?? null;
  }

  async getUserDevices(userId: string) {
    return this.db
      .select()
      .from(devices)
      .where(eq(devices.userId, userId))
      .orderBy(devices.boundAt);
  }
}
