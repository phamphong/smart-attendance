# Admin — Dashboard

![Dashboard](../../screenshots/admin/02-dashboard.png)

## Purpose
Company-wide (admin) or branch-wide (manager) overview of today's attendance, trend, and ranking.

## Access
- **Admin** — sees every branch aggregated (5 stat cards + trend + comparison + top branches).
- **Manager** — sees only their own branch (4 stat cards + trend + today's attendance table + leaderboard preview).

## Sections

### Stat cards
| Card | Meaning |
|------|---------|
| Total Employees | All active users in scope (admin = global, manager = branch) |
| Present | Today's `on_time` + `early_leave` records |
| Late | Today's `late` records |
| Absent | Expected − present − late − on-leave (only on a workday) |
| On Time Rate | `present / (present + late + absent)` × 100 |

### Attendance Trend
Bar chart of the last 7 days (Week) or 30 days (Month). Green = present, yellow = late, red = absent. The toggle persists across navigations within the session.

### Branch Comparison (admin only)
Progress bar per branch showing on-time ratio (`x/y`) for today.

### Top Branches (admin only)
Ranked list of branches by on-time rate this period. Rank 1 is highlighted gold.

### Today's Attendance (manager only)
Table of employees with check-in time + status badge (Present / Late / Absent / Leave).

### Leaderboard Preview (manager only)
Top 5 employees by combined on-time + full-time streak score.

## Data sources
- `GET /api/dashboard/today-summary[?branchId=…]`
- `GET /api/dashboard/trend?days=7|30`
- `GET /api/dashboard/branch-comparison`
- `GET /api/attendance?date=YYYY-MM-DD&branchId=…`
- `GET /api/users?branchId=…`

## Related code
- Page: [apps/admin/src/pages/DashboardPage.tsx](../../../apps/admin/src/pages/DashboardPage.tsx)
- Widgets: [apps/admin/src/components/dashboard](../../../apps/admin/src/components/dashboard)
