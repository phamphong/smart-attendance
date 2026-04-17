import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ReportsService } from './reports.service';
import { ReportScheduleService } from './report-schedule.service';
import { ReportProcessor } from './report.processor';
import { ReportSchedulerService } from './report-scheduler.service';
import { ReportsController, ReportSchedulesController } from './reports.controller';
import { DatabaseModule } from '../database/database.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [DatabaseModule, BullModule.registerQueue({ name: 'reports' }), NotificationsModule],
  controllers: [ReportsController, ReportSchedulesController],
  providers: [ReportsService, ReportScheduleService, ReportProcessor, ReportSchedulerService],
  exports: [ReportsService, ReportScheduleService, ReportSchedulerService],
})
export class ReportsModule {}
