import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { DevicesModule } from './devices/devices.module';
import { BranchesModule } from './branches/branches.module';
import { SpecialDaysModule } from './special-days/special-days.module';
import { AttendanceModule } from './attendance/attendance.module';

@Module({
  imports: [DatabaseModule, AuthModule, DevicesModule, BranchesModule, SpecialDaysModule, AttendanceModule],
  controllers: [AppController],
})
export class AppModule {}
