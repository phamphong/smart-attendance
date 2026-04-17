# Mobile — Leave

![Leave](../../screenshots/mobile/04-leave.png)

## Purpose
View remaining leave balances, submit new leave requests, and track the status of previously submitted requests.

## Route
`/(app)/leave`

## Sections

### Leave Balance card
Three counters (current / entitlement):
- **Annual** — e.g. `11 / 12`
- **Sick** — e.g. `5 / 5`
- **Personal** — e.g. `3 / 3`

The `annual` entitlement is set per-user by admin; sick and personal default to the company policy (typically 5 / 3).

### Request Leave button
Opens the [Request Leave](./request-leave.md) form.

### Leave Requests list
Chronological list (newest first) of the employee's own requests:
- Type badge (Annual / Sick / Personal / Unpaid)
- Date range (`Apr 14 – Apr 14, 2026`)
- Reason
- Status badge (Pending / Approved / Rejected)

Tapping a request opens a detail sheet where:
- **Pending** requests can be cancelled (`DELETE /api/leave-requests/:id`).
- **Approved/Rejected** are read-only.

## Data sources
- `GET /api/leave-requests/me`
- `GET /api/leave-balance/me`

## Related code
- Screen: [apps/mobile/app/(app)/leave.tsx](../../../apps/mobile/app/(app)/leave.tsx)
