import { Module } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { ReportScheduleService } from './report-schedule.service';
import { ReportsController, ReportSchedulesController } from './reports.controller';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [ReportsController, ReportSchedulesController],
  providers: [ReportsService, ReportScheduleService],
  exports: [ReportsService, ReportScheduleService],
})
export class ReportsModule {}
