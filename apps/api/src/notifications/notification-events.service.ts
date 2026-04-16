import { Injectable } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { PreferencesService } from './preferences.service';
import { PushService } from './push.service';
import { NotificationChannel, NotificationType } from '@smart-attendance/shared';

@Injectable()
export class NotificationEventsService {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly preferencesService: PreferencesService,
    private readonly pushService: PushService,
  ) {}

  async onEmployeeLate(
    userId: string,
    managerId: string,
    branchName: string,
  ): Promise<void> {
    const pref = await this.preferencesService.getPreferenceForType(
      managerId,
      NotificationType.LATE_ALERT,
    );

    const title = 'Employee Late Alert';
    const body = `An employee at ${branchName} has checked in late.`;

    if (pref.inAppEnabled) {
      await this.notificationsService.create(managerId, {
        title,
        body,
        type: NotificationType.LATE_ALERT,
        channel: NotificationChannel.IN_APP,
      });
    }

    if (pref.pushEnabled) {
      await this.pushService.sendPush(managerId, title, body);
    }
  }

  async onLeaveRequested(
    leaveId: string,
    userId: string,
    managerId: string,
  ): Promise<void> {
    const pref = await this.preferencesService.getPreferenceForType(
      managerId,
      NotificationType.LEAVE_STATUS,
    );

    const title = 'New Leave Request';
    const body = `A new leave request (ID: ${leaveId}) has been submitted and requires your review.`;

    if (pref.inAppEnabled) {
      await this.notificationsService.create(managerId, {
        title,
        body,
        type: NotificationType.LEAVE_STATUS,
        channel: NotificationChannel.IN_APP,
      });
    }

    if (pref.pushEnabled) {
      await this.pushService.sendPush(managerId, title, body);
    }
  }

  async onLeaveStatusChanged(
    leaveId: string,
    userId: string,
    status: string,
  ): Promise<void> {
    const pref = await this.preferencesService.getPreferenceForType(
      userId,
      NotificationType.LEAVE_STATUS,
    );

    const title = 'Leave Request Updated';
    const body = `Your leave request (ID: ${leaveId}) has been ${status}.`;

    if (pref.inAppEnabled) {
      await this.notificationsService.create(userId, {
        title,
        body,
        type: NotificationType.LEAVE_STATUS,
        channel: NotificationChannel.IN_APP,
      });
    }

    if (pref.pushEnabled) {
      await this.pushService.sendPush(userId, title, body);
    }
  }

  async onManualAttendance(userId: string, managerId: string): Promise<void> {
    const pref = await this.preferencesService.getPreferenceForType(
      managerId,
      NotificationType.LATE_ALERT,
    );

    const title = 'Manual Attendance Submitted';
    const body = `An employee has submitted a manual attendance record for review.`;

    if (pref.inAppEnabled) {
      await this.notificationsService.create(managerId, {
        title,
        body,
        type: NotificationType.LATE_ALERT,
        channel: NotificationChannel.IN_APP,
      });
    }

    if (pref.pushEnabled) {
      await this.pushService.sendPush(managerId, title, body);
    }
  }

  async onStreakMilestone(
    userId: string,
    streakType: string,
    days: number,
  ): Promise<void> {
    const pref = await this.preferencesService.getPreferenceForType(
      userId,
      NotificationType.STREAK_MILESTONE,
    );

    const title = 'Streak Milestone Reached!';
    const body = `Congratulations! You've reached a ${days}-day ${streakType} streak.`;

    if (pref.inAppEnabled) {
      await this.notificationsService.create(userId, {
        title,
        body,
        type: NotificationType.STREAK_MILESTONE,
        channel: NotificationChannel.IN_APP,
      });
    }

    if (pref.pushEnabled) {
      await this.pushService.sendPush(userId, title, body);
    }
  }
}
