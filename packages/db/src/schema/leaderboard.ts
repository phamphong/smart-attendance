import {
  pgTable,
  text,
  timestamp,
  jsonb,
  real,
  index,
} from 'drizzle-orm/pg-core';
import { branches } from './branch';

export type UserRanking = {
  position: number;
  userId: string;
  name: string;
  onTimeStreak: number;
  fullTimeStreak: number;
  score: number;
};

export const leaderboardCache = pgTable(
  'leaderboard_cache',
  {
    id: text('id').primaryKey(),
    branchId: text('branch_id').references(() => branches.id),
    period: text('period').notNull(), // e.g. "2026-W16", "2026-04"
    userRankings: jsonb('user_rankings').$type<UserRanking[]>().notNull(),
    branchScore: real('branch_score'),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('leaderboard_branch_period_idx').on(table.branchId, table.period),
  ],
);
