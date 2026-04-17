import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AttendanceService } from './attendance.service';
import { AttendanceController } from './attendance.controller';
import { AttendanceProcessor } from './attendance.processor';
import { AttendanceSchedulerService } from './attendance-scheduler.service';
import { DatabaseModule } from '../database/database.module';
import { BranchesModule } from '../branches/branches.module';
import { DevicesModule } from '../devices/devices.module';

@Module({
  imports: [DatabaseModule, BranchesModule, DevicesModule, BullModule.registerQueue({ name: 'attendance' })],
  controllers: [AttendanceController],
  providers: [AttendanceService, AttendanceProcessor, AttendanceSchedulerService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
