import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ReminderService } from './reminder.service';
import { PushService } from './push.service';

@Processor('notifications')
export class NotificationProcessor extends WorkerHost {
  constructor(
    private readonly reminderService: ReminderService,
    private readonly pushService: PushService,
  ) {
    super();
  }

  async process(job: Job): Promise<any> {
    switch (job.name) {
      case 'check-in-reminder':
        return this.reminderService.sendCheckInReminders();
      case 'check-out-reminder':
        return this.reminderService.sendCheckOutReminders();
      case 'send-push':
        return this.pushService.sendPush(job.data.userId, job.data.title, job.data.body);
    }
  }
}
