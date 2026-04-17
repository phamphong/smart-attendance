import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class AttendanceSchedulerService implements OnModuleInit {
  constructor(@InjectQueue('attendance') private readonly queue: Queue) {}

  async onModuleInit() {
    if (process.env.DISABLE_QUEUE === 'true') return;

    // Remove existing repeatable jobs to avoid duplicates
    const existing = await this.queue.getRepeatableJobs();
    for (const job of existing) {
      await this.queue.removeRepeatableByKey(job.key);
    }

    // Schedule absent marking daily at 23:00
    await this.queue.add(
      'mark-absent',
      { date: new Date().toISOString().split('T')[0] },
      {
        repeat: { pattern: '0 23 * * *' },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    );
  }
}
