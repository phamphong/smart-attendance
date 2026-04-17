import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { StreakService } from './streak.service';
import { LeaderboardService } from './leaderboard.service';
import { LeaderboardController } from './leaderboard.controller';
import { LeaderboardProcessor } from './leaderboard.processor';
import { LeaderboardSchedulerService } from './leaderboard-scheduler.service';
import { BadgesService } from './badges.service';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule, BullModule.registerQueue({ name: 'leaderboard' })],
  controllers: [LeaderboardController],
  providers: [StreakService, LeaderboardService, BadgesService, LeaderboardProcessor, LeaderboardSchedulerService],
  exports: [StreakService, LeaderboardService, BadgesService],
})
export class GamificationModule {}
