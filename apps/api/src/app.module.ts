import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { DevicesModule } from './devices/devices.module';
import { BranchesModule } from './branches/branches.module';
import { SpecialDaysModule } from './special-days/special-days.module';

@Module({
  imports: [DatabaseModule, AuthModule, DevicesModule, BranchesModule, SpecialDaysModule],
  controllers: [AppController],
})
export class AppModule {}
