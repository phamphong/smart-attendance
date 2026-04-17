# Mobile — Leaderboard

![Leaderboard](../../screenshots/mobile/05-leaderboard.png)

## Purpose
Gamification — shows how the employee ranks against peers in their branch and displays personal streaks + earned badges.

## Route
`/(app)/leaderboard`

## Sections

### Period toggle
`This Week` / `This Month` — switches the streak calculation window and re-fetches ranks.

### My Streaks card
Two counters:
- **Days On-time** — consecutive workdays with `on_time` check-ins.
- **Days Full-time** — consecutive workdays with both check-in + check-out recorded.

Each counter has a small icon (flame / star) and resets on the first breaking day.

### Branch Leaderboard table
Top 5 employees in the user's branch:
- Rank (with trophy/medal emoji for positions 1–3).
- Name (`(You)` suffix for the signed-in user, highlighted row).
- On-time streak column (flame icon).
- Full-time streak column (star icon).
- Score — weighted composite used for sorting.

### My Badges card
Grid of earned badges. Empty state: "No badges earned yet. Keep it up!"

Badge thresholds (current defaults):
| Badge | Requirement |
|-------|-------------|
| 5-day streak | On-time ≥ 5 consecutive days |
| 10-day streak | On-time ≥ 10 consecutive days |
| 30-day streak | On-time ≥ 30 consecutive days |
| Full-time week | Full-time ≥ 5 days |
| Perfect month | Full-time ≥ 30 days |

## Data sources
- `GET /api/leaderboard/branch/:branchId?period=week|month`
- `GET /api/leaderboard/me/streaks`
- `GET /api/leaderboard/me/badges`

## Related code
- Screen: [apps/mobile/app/(app)/leaderboard.tsx](../../../apps/mobile/app/(app)/leaderboard.tsx)
