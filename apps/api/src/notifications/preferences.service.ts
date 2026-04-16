import { Inject, Injectable } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { notificationPreferences } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import { NotificationType } from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';
import { randomUUID } from 'crypto';

export interface UpdatePreferenceInput {
  pushEnabled?: boolean;
  inAppEnabled?: boolean;
  emailEnabled?: boolean;
}

const ALL_NOTIFICATION_TYPES = Object.values(NotificationType);

@Injectable()
export class PreferencesService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  async getPreferences(userId: string) {
    const existing = await this.db
      .select()
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, userId));

    // If user has no preferences at all, create defaults for all types
    if (existing.length === 0) {
      return this.createDefaults(userId);
    }

    // Fill in any missing types
    const existingTypes = new Set(existing.map((p) => p.notificationType));
    const missingTypes = ALL_NOTIFICATION_TYPES.filter((t) => !existingTypes.has(t));

    if (missingTypes.length > 0) {
      const newPrefs = await this.db
        .insert(notificationPreferences)
        .values(
          missingTypes.map((type) => ({
            id: randomUUID(),
            userId,
            notificationType: type,
            pushEnabled: true,
            inAppEnabled: true,
            emailEnabled: false,
          })),
        )
        .returning();
      return [...existing, ...newPrefs];
    }

    return existing;
  }

  async updatePreference(
    userId: string,
    type: NotificationType,
    update: UpdatePreferenceInput,
  ) {
    // Try to find existing preference
    const [existing] = await this.db
      .select()
      .from(notificationPreferences)
      .where(
        and(
          eq(notificationPreferences.userId, userId),
          eq(notificationPreferences.notificationType, type),
        ),
      )
      .limit(1);

    if (existing) {
      const [updated] = await this.db
        .update(notificationPreferences)
        .set({
          ...(update.pushEnabled !== undefined && { pushEnabled: update.pushEnabled }),
          ...(update.inAppEnabled !== undefined && { inAppEnabled: update.inAppEnabled }),
          ...(update.emailEnabled !== undefined && { emailEnabled: update.emailEnabled }),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(notificationPreferences.userId, userId),
            eq(notificationPreferences.notificationType, type),
          ),
        )
        .returning();
      return updated;
    }

    // Insert with defaults overridden by provided values
    const [inserted] = await this.db
      .insert(notificationPreferences)
      .values({
        id: randomUUID(),
        userId,
        notificationType: type,
        pushEnabled: update.pushEnabled ?? true,
        inAppEnabled: update.inAppEnabled ?? true,
        emailEnabled: update.emailEnabled ?? false,
      })
      .returning();

    return inserted;
  }

  async getPreferenceForType(
    userId: string,
    type: NotificationType,
  ) {
    const [pref] = await this.db
      .select()
      .from(notificationPreferences)
      .where(
        and(
          eq(notificationPreferences.userId, userId),
          eq(notificationPreferences.notificationType, type),
        ),
      )
      .limit(1);

    // Return defaults if not found
    return pref ?? {
      userId,
      notificationType: type,
      pushEnabled: true,
      inAppEnabled: true,
      emailEnabled: false,
    };
  }

  private async createDefaults(userId: string) {
    const defaults = ALL_NOTIFICATION_TYPES.map((type) => ({
      id: randomUUID(),
      userId,
      notificationType: type,
      pushEnabled: true,
      inAppEnabled: true,
      emailEnabled: false,
    }));

    return this.db
      .insert(notificationPreferences)
      .values(defaults)
      .returning();
  }
}
