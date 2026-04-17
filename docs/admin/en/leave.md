# Admin — Leave

![Leave management](../../screenshots/admin/06-leave.png)

## Purpose
Approve or reject leave requests submitted by employees from the mobile app.

## Access
- **Admin** — sees requests from all branches.
- **Manager** — sees requests from their branch only.

## Tabs
| Tab | Contents |
|-----|----------|
| Pending | Requests awaiting decision. A count badge shows the queue size. |
| All Requests | Full history including Approved / Rejected / Cancelled. |

## Columns
| Column | Description |
|--------|-------------|
| Employee | Requester name. |
| Type | `annual` / `sick` / `personal` / `unpaid` — colored pill. |
| Date Range | Inclusive start–end. Single-day requests show the same date twice. |
| Reason | Text provided by the employee (required). |
| Status | `pending` / `approved` / `rejected` — colored badge. |
| Actions | Green check (approve) and red cross (reject) — only on Pending. |

## Mutations
- `PATCH /api/leave-requests/:id/approve`
- `PATCH /api/leave-requests/:id/reject`

On approval, attendance records for the date range are flagged as `on_leave` (excluded from Absent counts) and the employee's annual-leave balance is decremented for type `annual`.

## Related code
- Page: [apps/admin/src/pages/LeavePage.tsx](../../../apps/admin/src/pages/LeavePage.tsx)
