import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class NotificationSchedulerService implements OnModuleInit {
  constructor(@InjectQueue('notifications') private readonly queue: Queue) {}

  async onModuleInit() {
    if (process.env.DISABLE_QUEUE === 'true') return;

    // Remove existing repeatable jobs to avoid duplicates
    const existing = await this.queue.getRepeatableJobs();
    for (const job of existing) {
      await this.queue.removeRepeatableByKey(job.key);
    }

    // Schedule check-in reminders at 07:50 daily (10 min before typical 08:00 check-in)
    await this.queue.add(
      'check-in-reminder',
      {},
      {
        repeat: { pattern: '50 7 * * *' },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    );

    // Schedule check-out reminders at 16:50 daily (10 min before typical 17:00 check-out)
    await this.queue.add(
      'check-out-reminder',
      {},
      {
        repeat: { pattern: '50 16 * * *' },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    );
  }
}
