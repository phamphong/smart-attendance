import { Module } from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { AttendanceController } from './attendance.controller';
import { DatabaseModule } from '../database/database.module';
import { BranchesModule } from '../branches/branches.module';
import { DevicesModule } from '../devices/devices.module';

@Module({
  imports: [DatabaseModule, BranchesModule, DevicesModule],
  controllers: [AttendanceController],
  providers: [AttendanceService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
