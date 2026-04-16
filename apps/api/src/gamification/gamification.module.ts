import { Module } from '@nestjs/common';
import { StreakService } from './streak.service';
import { LeaderboardService } from './leaderboard.service';
import { LeaderboardController } from './leaderboard.controller';
import { BadgesService } from './badges.service';

@Module({
  controllers: [LeaderboardController],
  providers: [StreakService, LeaderboardService, BadgesService],
  exports: [StreakService, LeaderboardService, BadgesService],
})
export class GamificationModule {}
