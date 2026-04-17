# Admin — Reports

![Reports](../../screenshots/admin/09-reports.png)

## Purpose
Generate downloadable attendance reports, configure recurring schedules, and browse the history of past exports.

## Access
Admin + Manager (manager reports are auto-scoped to their branch).

## Tabs

### Generate
Create a report on demand.
- **Start Date / End Date** — inclusive range.
- **Branch (optional)** — `All Branches` or a specific one (admin only).
- **Format** — `Excel (.xlsx)`, `CSV`, or `PDF`.
- **Generate Report** — enqueues a BullMQ job; the file is delivered via the History tab when ready (and emailed to the admin if SMTP is configured).

### Schedules
Recurring reports:
- **Name**, **Cron Expression** (5-field), **Recipients** (comma-separated emails), **Branch** + **Format**.
- Toggle to enable/disable.
- Next run time is displayed per row.

### History
Chronological list of past reports with status (`queued` / `running` / `ready` / `failed`) and a download link once ready. Failed jobs show the error message.

## Mutations
- `POST /api/reports/generate`
- `POST /api/reports/schedules`, `PATCH /api/reports/schedules/:id`, `DELETE /api/reports/schedules/:id`
- `GET /api/reports/history`
- `GET /api/reports/:id/download`

## Related code
- Page: [apps/admin/src/pages/ReportsPage.tsx](../../../apps/admin/src/pages/ReportsPage.tsx)
