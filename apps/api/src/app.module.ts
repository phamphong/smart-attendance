import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { DevicesModule } from './devices/devices.module';
import { BranchesModule } from './branches/branches.module';

@Module({
  imports: [DatabaseModule, AuthModule, DevicesModule, BranchesModule],
  controllers: [AppController],
})
export class AppModule {}
