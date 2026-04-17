# Mobile — Manual Attendance

![Manual Attendance](../../screenshots/mobile/08-manual-attendance.png)

## Purpose
Lets an employee submit a retroactive check-in/out for a day they were physically present but unable to use the normal geofenced check-in (phone dead, internet down, etc.). The request goes to their manager for approval.

## Entry point
History screen → **Chấm công bù** button at the top.

## Fields
| Field | Format | Required | Notes |
|-------|--------|----------|-------|
| Date | `YYYY-MM-DD` | yes | Must be in the past (today or earlier). Cannot be on a non-workday or a day that already has an attendance record. |
| Check-in Time | `HH:MM` (24h) | yes | Default `09:00`. |
| Check-out Time | `HH:MM` (24h) | yes | Default `18:00`. Must be after check-in. |
| Reason | Text | yes | Must describe why normal check-in was not possible. |

## Actions
- **Cancel** — closes the sheet.
- **Submit Request** — `POST /api/attendance/manual-request`. On success, a new row appears in the Attendance list (admin) with `manualStatus: pending`.

## Approval flow
1. Manager (or admin for HQ) sees the request on admin → Attendance (with `Manual entries only` checkbox).
2. Approving writes an attendance record with `method: manual`, `status` recomputed from the submitted times against the branch schedule.
3. Rejecting dismisses the request; employee can resubmit with corrected info.

## Related code
- Component: [apps/mobile/src/components/ManualAttendanceForm.tsx](../../../apps/mobile/src/components/ManualAttendanceForm.tsx)
