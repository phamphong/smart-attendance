# Mobile — History

![History](../../screenshots/mobile/03-history.png)

## Purpose
Monthly calendar heat-map of the employee's own attendance. Lets them see streak-breaks at a glance and request manual attendance for missed days.

## Route
`/(app)/history`

## Sections

### Month navigator
Prev / next arrow buttons and the current month label.

### "Chấm công bù" button (manual attendance)
Opens the [Manual Attendance](./manual-attendance.md) form for submitting a retroactive check-in request.

### Calendar grid
7-column grid (Mon–Sun). Each cell is a day of the selected month, coloured by status:

| Colour | Meaning |
|--------|---------|
| Green | `On Time` |
| Orange (ring) | `Early Leave` |
| Yellow | `Late` |
| Red | `Absent` |
| Blue | `Leave` (approved) |
| Gray | `Manual` (approved manual request) |
| White | No record (future, weekend, or non-workday) |

Tapping a day opens a detail sheet with check-in / check-out times and status; for workdays without a record there is an inline "Request manual attendance" action.

### Legend
Colour key shown below the grid.

## Data sources
- `GET /api/attendance/me?month=YYYY-MM`

## Related code
- Screen: [apps/mobile/app/(app)/history.tsx](../../../apps/mobile/app/(app)/history.tsx)
- Manual form: [apps/mobile/src/components/ManualAttendanceForm.tsx](../../../apps/mobile/src/components/ManualAttendanceForm.tsx)
