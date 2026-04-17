import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotificationProcessor } from './notification.processor';
import { ReminderService } from './reminder.service';
import { PushService } from './push.service';

describe('NotificationProcessor', () => {
  let processor: NotificationProcessor;
  let reminderService: Partial<ReminderService>;
  let pushService: Partial<PushService>;

  beforeEach(() => {
    reminderService = {
      sendCheckInReminders: vi.fn().mockResolvedValue(undefined),
      sendCheckOutReminders: vi.fn().mockResolvedValue(undefined),
    };
    pushService = {
      sendPush: vi.fn().mockResolvedValue(undefined),
    };
    processor = new NotificationProcessor(
      reminderService as ReminderService,
      pushService as PushService,
    );
  });

  describe('process', () => {
    it('routes check-in-reminder to sendCheckInReminders', async () => {
      const job = { name: 'check-in-reminder', data: {} } as any;

      await processor.process(job);

      expect(reminderService.sendCheckInReminders).toHaveBeenCalled();
      expect(reminderService.sendCheckOutReminders).not.toHaveBeenCalled();
    });

    it('routes check-out-reminder to sendCheckOutReminders', async () => {
      const job = { name: 'check-out-reminder', data: {} } as any;

      await processor.process(job);

      expect(reminderService.sendCheckOutReminders).toHaveBeenCalled();
      expect(reminderService.sendCheckInReminders).not.toHaveBeenCalled();
    });

    it('routes send-push to pushService.sendPush with correct data', async () => {
      const job = {
        name: 'send-push',
        data: { userId: 'user-1', title: 'Hello', body: 'World' },
      } as any;

      await processor.process(job);

      expect(pushService.sendPush).toHaveBeenCalledWith('user-1', 'Hello', 'World');
    });

    it('returns undefined for unknown job names', async () => {
      const job = { name: 'unknown-job', data: {} } as any;

      const result = await processor.process(job);

      expect(reminderService.sendCheckInReminders).not.toHaveBeenCalled();
      expect(reminderService.sendCheckOutReminders).not.toHaveBeenCalled();
      expect(pushService.sendPush).not.toHaveBeenCalled();
      expect(result).toBeUndefined();
    });
  });
});
