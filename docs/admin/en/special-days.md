# Admin — Special Days

![Special Days](../../screenshots/admin/07-special-days.png)

## Purpose
Define holidays, company events, and other non-standard workdays. Attendance expectations and absence calculations respect these rules.

## Access
Admin only.

## Columns
| Column | Description |
|--------|-------------|
| Date | Single calendar date. |
| Title | Display name (e.g. `New Year's Day`). |
| Type | `HOLIDAY` — no-work / `EVENT` — awareness only / `HALF_DAY` — half-day schedule. |
| Scope | `GLOBAL` (applies to every branch) or `BRANCH` (single branch). |
| Description | Free text (optional). |
| Actions | Pencil (edit) / Trash (delete). |

## Add Special Day dialog
- **Date** — single day.
- **Title** — required.
- **Type** — holiday / event / half-day.
- **Scope** — global or specific branch.
- **Description** — optional.

## Mutations
- `POST /api/special-days`
- `PATCH /api/special-days/:id`
- `DELETE /api/special-days/:id`

## Effect on attendance
- `HOLIDAY` (global or branch-scoped): mobile check-in is still allowed, but no `absent` is recorded for that day and dashboard counts skip the day entirely.
- `EVENT`: metadata only — no gating change.
- `HALF_DAY`: expected check-out time shifts to the half-day value defined in the branch schedule.

## Related code
- Page: [apps/admin/src/pages/SpecialDaysPage.tsx](../../../apps/admin/src/pages/SpecialDaysPage.tsx)
