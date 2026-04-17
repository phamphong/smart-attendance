import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { LeaderboardService } from './leaderboard.service';

@Processor('leaderboard')
export class LeaderboardProcessor extends WorkerHost {
  constructor(private readonly leaderboardService: LeaderboardService) {
    super();
  }

  async process(job: Job): Promise<any> {
    if (job.name === 'refresh-all') {
      return this.leaderboardService.refreshAll();
    }
  }
}
