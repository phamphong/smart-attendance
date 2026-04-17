import { Inject, Injectable } from '@nestjs/common';
import Expo, { ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import { eq, and } from 'drizzle-orm';
import { DATABASE_TOKEN } from '../database/database.providers';
import { type Database, devices } from '@smart-attendance/db';

@Injectable()
export class PushService {
  private expo = new Expo();

  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}

  async registerToken(userId: string, token: string): Promise<void> {
    // Update the active device's push token
    const activeDevice = await this.db.query.devices.findFirst({
      where: and(eq(devices.userId, userId), eq(devices.isActive, true)),
    });

    if (activeDevice) {
      await this.db.update(devices)
        .set({ pushToken: token })
        .where(eq(devices.id, activeDevice.id));
    }
  }

  async sendPush(userId: string, title: string, body: string): Promise<void> {
    // Get user's active device push token
    const device = await this.db.query.devices.findFirst({
      where: and(eq(devices.userId, userId), eq(devices.isActive, true)),
    });

    if (!device?.pushToken || !Expo.isExpoPushToken(device.pushToken)) {
      console.log(`[PUSH] No valid token for user ${userId}, skipping`);
      return;
    }

    const message: ExpoPushMessage = {
      to: device.pushToken,
      sound: 'default',
      title,
      body,
    };

    try {
      const [ticket] = await this.expo.sendPushNotificationsAsync([message]);
      if ((ticket as any).status === 'error') {
        console.error(`[PUSH] Error sending to ${userId}:`, (ticket as any).message);
      }
    } catch (err) {
      console.error(`[PUSH] Failed to send to ${userId}:`, err);
    }
  }

  async sendPushBatch(messages: { userId: string; title: string; body: string }[]): Promise<void> {
    // Collect tokens
    const pushMessages: ExpoPushMessage[] = [];

    for (const msg of messages) {
      const device = await this.db.query.devices.findFirst({
        where: and(eq(devices.userId, msg.userId), eq(devices.isActive, true)),
      });

      if (device?.pushToken && Expo.isExpoPushToken(device.pushToken)) {
        pushMessages.push({
          to: device.pushToken,
          sound: 'default',
          title: msg.title,
          body: msg.body,
        });
      }
    }

    if (pushMessages.length === 0) return;

    const chunks = this.expo.chunkPushNotifications(pushMessages);
    for (const chunk of chunks) {
      try {
        await this.expo.sendPushNotificationsAsync(chunk);
      } catch (err) {
        console.error('[PUSH] Batch send failed:', err);
      }
    }
  }
}
