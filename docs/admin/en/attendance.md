# Admin — Attendance

![Attendance list](../../screenshots/admin/05-attendance.png)

## Purpose
Audit view of raw attendance records: who checked in, when, how, and with what status.

## Access
- **Admin** — every branch; branch dropdown lets you filter.
- **Manager** — auto-scoped to their own branch.

## Controls
| Control | Description |
|---------|-------------|
| Date | Defaults to today; any past or future date. |
| Branch | Admin: `All Branches` or a specific one. Hidden for managers. |
| Manual entries only | Toggle to show only manual-attendance requests. |

## Columns
| Column | Description |
|--------|-------------|
| Employee | Name (or userId fallback if not resolvable). |
| Check In | First check-in timestamp of the day, local time. `—` if none. |
| Check Out | Last check-out timestamp, local time. `—` if still open. |
| Status | `on_time` / `late` / `early_leave` / `absent` — colored badge. |
| Method | `wifi` / `gps` / `manual`. |
| Manual | If the record originated from a manual request: Pending / Approved / Rejected + link. |

## Data sources
- `GET /api/attendance?date=YYYY-MM-DD&branchId=…&manualOnly=…`

## Notes
Employees who did not check in on a workday appear with status `absent`. Non-workdays (per branch schedule + global special days) are excluded from the expected count.

## Related code
- Page: [apps/admin/src/pages/AttendancePage.tsx](../../../apps/admin/src/pages/AttendancePage.tsx)
