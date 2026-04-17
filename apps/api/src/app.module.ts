import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { DevicesModule } from './devices/devices.module';
import { BranchesModule } from './branches/branches.module';
import { SpecialDaysModule } from './special-days/special-days.module';
import { AttendanceModule } from './attendance/attendance.module';
import { UsersModule } from './users/users.module';
import { LeaveModule } from './leave/leave.module';
import { GamificationModule } from './gamification/gamification.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReportsModule } from './reports/reports.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { QueueModule } from './queue/queue.module';

@Module({
  imports: [QueueModule, DatabaseModule, AuthModule, DevicesModule, BranchesModule, SpecialDaysModule, AttendanceModule, UsersModule, LeaveModule, GamificationModule, NotificationsModule, ReportsModule, DashboardModule],
  controllers: [AppController],
})
export class AppModule {}
