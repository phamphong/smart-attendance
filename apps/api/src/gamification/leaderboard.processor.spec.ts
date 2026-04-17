import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LeaderboardProcessor } from './leaderboard.processor';
import { LeaderboardService } from './leaderboard.service';

describe('LeaderboardProcessor', () => {
  let processor: LeaderboardProcessor;
  let leaderboardService: Partial<LeaderboardService>;

  beforeEach(() => {
    leaderboardService = {
      refreshAll: vi.fn().mockResolvedValue(undefined),
    };
    processor = new LeaderboardProcessor(leaderboardService as LeaderboardService);
  });

  describe('process', () => {
    it('calls refreshAll for refresh-all job', async () => {
      const job = { name: 'refresh-all', data: {} } as any;

      await processor.process(job);

      expect(leaderboardService.refreshAll).toHaveBeenCalled();
    });

    it('returns undefined for unknown job names', async () => {
      const job = { name: 'unknown-job', data: {} } as any;

      const result = await processor.process(job);

      expect(leaderboardService.refreshAll).not.toHaveBeenCalled();
      expect(result).toBeUndefined();
    });
  });
});
