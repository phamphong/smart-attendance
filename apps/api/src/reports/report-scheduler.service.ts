import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { reportSchedules } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import { DATABASE_TOKEN } from '../database/database.providers';

@Injectable()
export class ReportSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(ReportSchedulerService.name);

  constructor(
    @InjectQueue('reports') private readonly queue: Queue,
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  async onModuleInit() {
    if (process.env.DISABLE_QUEUE === 'true') return;

    try {
      // Load all active report schedules and register their jobs
      const activeSchedules = await this.db
        .select()
        .from(reportSchedules)
        .where(eq(reportSchedules.isActive, true));

      // Remove all existing report repeatable jobs first
      const existing = await this.queue.getRepeatableJobs();
      for (const job of existing) {
        await this.queue.removeRepeatableByKey(job.key);
      }

      // Re-register each active schedule
      for (const schedule of activeSchedules) {
        await this.scheduleReport(schedule.id, schedule.cronExpression);
      }
    } catch (err) {
      this.logger.warn(
        `Could not initialise report schedules (run migrations?): ${(err as Error).message}`,
      );
    }
  }

  async scheduleReport(scheduleId: string, cronExpression: string): Promise<void> {
    await this.queue.add(
      'generate-scheduled',
      { scheduleId },
      {
        repeat: { pattern: cronExpression },
        jobId: `report-schedule:${scheduleId}`,
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    );
  }

  async removeScheduledReport(scheduleId: string): Promise<void> {
    const existing = await this.queue.getRepeatableJobs();
    for (const job of existing) {
      if (job.key.includes(scheduleId)) {
        await this.queue.removeRepeatableByKey(job.key);
      }
    }
  }
}
