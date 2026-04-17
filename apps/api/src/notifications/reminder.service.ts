import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, lt, isNull } from 'drizzle-orm';
import { attendanceRecords, branches, user } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import { NotificationChannel, NotificationType } from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';
import { NotificationsService } from './notifications.service';
import { PushService } from './push.service';

@Injectable()
export class ReminderService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly notificationsService: NotificationsService,
    private readonly pushService: PushService,
  ) {}

  async sendCheckInReminders(): Promise<void> {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const dayOfWeek = now.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

    // 1. Get all branches
    const allBranches = await this.db.select().from(branches);

    for (const branch of allBranches) {
      // 2. Check today's schedule for this branch
      const daySchedule = branch.workSchedule[dayOfWeek];
      if (!daySchedule) continue; // day off — skip

      // 3. Get active employees in this branch who haven't checked in today
      const checkedInToday = await this.db
        .select({ userId: attendanceRecords.userId })
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.branchId, branch.id),
            gte(attendanceRecords.checkInAt, startOfDay),
            lt(attendanceRecords.checkInAt, endOfDay),
          ),
        );

      const checkedInUserIds = new Set(checkedInToday.map((r) => r.userId));

      const activeEmployees = await this.db
        .select()
        .from(user)
        .where(and(eq(user.branchId, branch.id), eq(user.status, 'active')));

      // 4. For each employee who hasn't checked in, send notification + push
      for (const emp of activeEmployees) {
        if (checkedInUserIds.has(emp.id)) continue;

        await this.notificationsService.create(emp.id, {
          title: 'Check-in Reminder',
          body: `Don't forget to check in! Your work starts at ${daySchedule.check_in}.`,
          type: NotificationType.CHECKIN_REMINDER,
          channel: NotificationChannel.PUSH,
        });

        await this.pushService.sendPush(
          emp.id,
          'Check-in Reminder',
          `Don't forget to check in! Your work starts at ${daySchedule.check_in}.`,
        );
      }
    }
  }

  async sendCheckOutReminders(): Promise<void> {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const dayOfWeek = now.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

    // 1. Get all branches
    const allBranches = await this.db.select().from(branches);

    for (const branch of allBranches) {
      // 2. Check today's schedule for this branch
      const daySchedule = branch.workSchedule[dayOfWeek];
      if (!daySchedule) continue; // day off — skip

      // 3. Get active employees who checked in but haven't checked out today
      const openCheckIns = await this.db
        .select({ userId: attendanceRecords.userId })
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.branchId, branch.id),
            gte(attendanceRecords.checkInAt, startOfDay),
            lt(attendanceRecords.checkInAt, endOfDay),
            isNull(attendanceRecords.checkOutAt),
          ),
        );

      // 4. For each employee with an open check-in, send notification + push
      for (const record of openCheckIns) {
        await this.notificationsService.create(record.userId, {
          title: 'Check-out Reminder',
          body: `Don't forget to check out! Your work ends at ${daySchedule.check_out}.`,
          type: NotificationType.CHECKOUT_REMINDER,
          channel: NotificationChannel.PUSH,
        });

        await this.pushService.sendPush(
          record.userId,
          'Check-out Reminder',
          `Don't forget to check out! Your work ends at ${daySchedule.check_out}.`,
        );
      }
    }
  }
}
