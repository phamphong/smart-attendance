import { Injectable } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { PushService } from './push.service';

@Injectable()
export class ReminderService {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly pushService: PushService,
  ) {}

  // Called by a future BullMQ job
  async sendCheckInReminders(): Promise<void> {
    // 1. Get all branches and their work schedules
    // 2. Find branches where check-in is X minutes from now
    // 3. Get employees of those branches who haven't checked in
    // 4. Send push + create in-app notification
    // TODO: implement when BullMQ is integrated
  }

  async sendCheckOutReminders(): Promise<void> {
    // Similar for check-out
    // TODO: implement when BullMQ is integrated
  }
}
