import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class LeaderboardSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(LeaderboardSchedulerService.name);

  constructor(@InjectQueue('leaderboard') private readonly queue: Queue) {}

  async onModuleInit() {
    if (process.env.DISABLE_QUEUE === 'true') return;

    try {
      // Remove existing repeatable jobs to avoid duplicates
      const existing = await this.queue.getRepeatableJobs();
      for (const job of existing) {
        await this.queue.removeRepeatableByKey(job.key);
      }

      // Schedule daily leaderboard refresh at 00:30 (after absent marking at 23:00)
      await this.queue.add(
        'refresh-all',
        {},
        {
          repeat: { pattern: '30 0 * * *' },
          removeOnComplete: 100,
          removeOnFail: 50,
        },
      );
    } catch (err) {
      this.logger.warn(
        `Could not schedule leaderboard refresh (Redis down?): ${(err as Error).message}`,
      );
    }
  }
}
