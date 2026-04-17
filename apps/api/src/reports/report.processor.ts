import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ReportsService } from './reports.service';

@Processor('reports')
export class ReportProcessor extends WorkerHost {
  constructor(private readonly reportsService: ReportsService) {
    super();
  }

  async process(job: Job): Promise<any> {
    if (job.name === 'generate-scheduled') {
      const { scheduleId } = job.data;
      return this.reportsService.generateFromSchedule(scheduleId);
    }
  }
}
