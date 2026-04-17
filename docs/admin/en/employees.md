# Admin — Employees

![Employees list](../../screenshots/admin/04-employees.png)

## Purpose
Manage all users (admin / manager / employee): assign branch, change role, deactivate, unbind mobile device.

## Access
- **Admin** — sees all users across branches; branch filter is visible.
- **Manager** — sees only users in their own branch; branch filter is hidden.

## Filters
Three dropdowns combined with AND logic:
- Branch (admin only)
- Role — `admin` / `manager` / `employee`
- Status — `active` / `inactive`

## Table columns
| Column | Description |
|--------|-------------|
| Name | User's display name. |
| Email | Login email (unique). |
| Code | Employee code (`EMP0001` …). |
| Role | Badge color: admin = blue, manager = yellow, employee = gray. |
| Branch | Resolved from `branchId`; `—` if unassigned. |
| Status | `Active` (green) / `Inactive` (red). |
| Actions | Pencil to edit. |

## Edit Employee dialog
- **Name**, **Employee Code** (editable)
- **Role** — admin / manager / employee
- **Branch** — any branch or "No Branch"
- **Status** — active / inactive
- **Bound Device** section — shows the device fingerprint bound on mobile. **Unbind** forces the employee to re-register on next mobile sign-in. The unbind confirmation is irreversible.

## Mutations
- `PATCH /api/users/:id`
- `DELETE /api/users/:id/device`

## Related code
- Page: [apps/admin/src/pages/EmployeesPage.tsx](../../../apps/admin/src/pages/EmployeesPage.tsx)
