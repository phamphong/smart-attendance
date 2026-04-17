import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { AttendanceService } from './attendance.service';

@Processor('attendance')
export class AttendanceProcessor extends WorkerHost {
  constructor(private readonly attendanceService: AttendanceService) {
    super();
  }

  async process(job: Job): Promise<any> {
    if (job.name === 'mark-absent') {
      const { date } = job.data;
      return this.attendanceService.markAbsentForDate(date);
    }
  }
}
