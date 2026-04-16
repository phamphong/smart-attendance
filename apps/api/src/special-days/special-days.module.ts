import { Module } from '@nestjs/common';
import { SpecialDaysService } from './special-days.service';
import { SpecialDaysController } from './special-days.controller';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [SpecialDaysController],
  providers: [SpecialDaysService],
  exports: [SpecialDaysService],
})
export class SpecialDaysModule {}
