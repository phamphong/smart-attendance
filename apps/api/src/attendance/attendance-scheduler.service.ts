import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class AttendanceSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(AttendanceSchedulerService.name);

  constructor(@InjectQueue('attendance') private readonly queue: Queue) {}

  async onModuleInit() {
    if (process.env.DISABLE_QUEUE === 'true') return;

    try {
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
    } catch (err) {
      this.logger.warn(
        `Could not schedule absent marking (Redis down?): ${(err as Error).message}`,
      );
    }
  }
}
