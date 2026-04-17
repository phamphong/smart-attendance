# Admin — Leaderboard

![Leaderboard](../../screenshots/admin/08-leaderboard.png)

## Purpose
Rank employees within a branch or across the whole system by attendance performance (on-time streak, full-time streak, composite score).

## Access
- **Admin** — both tabs (Branch Rankings for any branch + System Rankings across all branches).
- **Manager** — Branch Rankings only, scoped to their branch.

## Controls
- **Period selector** (top-right) — `Current Month`, `Previous Month`, `Last 7 Days`, etc.
- **Tabs** — Branch Rankings / System Rankings.
- **Branch dropdown** (admin, Branch tab) — pick the branch to rank.

## Columns
| Column | Description |
|--------|-------------|
| # | Rank position. |
| Employee | Name of the user. |
| On-time Streak | Consecutive days of `on_time` check-ins. |
| Full-time Streak | Consecutive days of both check-in and check-out recorded. |
| Score | Weighted composite used for sorting. |

## Streak rules
- A streak resets when the employee is `late`, `absent`, or misses a check-out (for the full-time streak).
- Days flagged `on_leave` or falling on a holiday pause the streak rather than break it.

## Data sources
- `GET /api/leaderboard/branch/:branchId?period=…`
- `GET /api/leaderboard/system?period=…`

## Related code
- Page: [apps/admin/src/pages/LeaderboardPage.tsx](../../../apps/admin/src/pages/LeaderboardPage.tsx)
