import { Injectable } from '@nestjs/common';
import { StreakService } from './streak.service';

// ─── Badge Definitions ────────────────────────────────────────────────────────

export type Badge = {
  id: string;
  name: string;
  type: string;
  threshold: number;
  earnedAt: Date;
};

const BADGE_DEFINITIONS = [
  { id: 'on-time-7', name: '7-day On-time', type: 'on_time', threshold: 7 },
  { id: 'on-time-30', name: '30-day On-time', type: 'on_time', threshold: 30 },
  { id: 'on-time-90', name: '90-day On-time', type: 'on_time', threshold: 90 },
  { id: 'full-time-7', name: '7-day Full-time', type: 'full_time', threshold: 7 },
  { id: 'full-time-30', name: '30-day Full-time', type: 'full_time', threshold: 30 },
  {
    id: 'perfect-month',
    name: 'Perfect Month',
    type: 'perfect_month',
    threshold: 0,
  },
] as const;

// ─── Service ─────────────────────────────────────────────────────────────────

@Injectable()
export class BadgesService {
  constructor(private readonly streakService: StreakService) {}

  async checkBadges(userId: string, branchId: string): Promise<Badge[]> {
    const streak = await this.streakService.calculateStreak(userId, branchId);
    const earned: Badge[] = [];
    const now = new Date();

    for (const def of BADGE_DEFINITIONS) {
      if (def.type === 'on_time' && streak.onTimeStreak >= def.threshold) {
        earned.push({ ...def, earnedAt: now });
      }

      if (def.type === 'full_time' && streak.fullTimeStreak >= def.threshold) {
        earned.push({ ...def, earnedAt: now });
      }

      // TODO: perfect_month requires checking all working days in the month
      // are attended on time — skip for now
    }

    return earned;
  }
}
