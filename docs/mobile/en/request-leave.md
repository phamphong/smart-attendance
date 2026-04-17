# Mobile — Request Leave

![Request Leave form](../../screenshots/mobile/09-request-leave.png)

## Purpose
Form for submitting a leave request, which is queued for approval by the manager / admin.

## Entry point
Leave screen → **Request Leave** button.

## Fields
| Field | Required | Notes |
|-------|----------|-------|
| Leave Type | yes | Pill selector: `Annual`, `Sick`, `Personal`, `Unpaid`. Default `Annual`. |
| Start Date | yes | `YYYY-MM-DD`; defaults to today. |
| End Date | yes | `YYYY-MM-DD`; must be ≥ start. Same-day is allowed. |
| Reason | yes | Free-text justification. |

## Validation (client + server)
- Start ≤ End.
- Start must not be before today minus the configured back-dating limit (default `0` — i.e. no back-dating).
- For `Annual`, the request duration must fit within the remaining annual balance.
- For `Sick`, exceeding the policy cap flips the type to `Unpaid` (informational hint shown).

## Actions
- **Cancel** — closes the sheet.
- **Submit Leave Request** — `POST /api/leave-requests`. Response appears in the employee's Leave tab with status `Pending`.

## After submission
- Request is visible on admin → Leave → Pending tab for the branch's manager.
- Push notification `Leave Status` fires on approval / rejection.
- Annual balance is decremented on approval, not on submission.

## Related code
- Screen: [apps/mobile/app/(app)/leave.tsx](../../../apps/mobile/app/(app)/leave.tsx) (form is inline)
