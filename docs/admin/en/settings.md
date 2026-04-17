# Admin — Settings

![Settings](../../screenshots/admin/10-settings.png)

## Purpose
System-wide configuration of notification delivery. Admin-only.

## Sections

### Notification Preferences
A matrix of notification types × delivery channels.

Notification types:
- **Check-in Reminder** — push before the workday starts if the employee has not checked in.
- **Check-out Reminder** — push at end-of-day if the employee has not checked out.
- **Late Alert** — sent to the employee (and to their manager's inbox) when a check-in is logged as `late`.
- **Leave Status** — when a leave request is approved / rejected.
- **Overtime** — if check-out time exceeds the branch schedule by a threshold.
- **Streak Milestone** — badge earned at 5/10/30/60-day streaks.
- **Report** — when a generated or scheduled report becomes ready.

Channels (toggles per row):
- **Push** — Expo push notifications to bound mobile devices.
- **In-App** — shows up in the mobile Notifications screen.
- **Email** — delivered via the SMTP server configured below.

### Channel Configuration
Read-only summary of integration targets:
- **Email (SMTP)** — read from environment vars (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`).
- **Slack Webhook** — if `SLACK_WEBHOOK_URL` is set.
- **Expo Push** — always on; uses `expo-server-sdk`.

Changes to channel credentials require a server restart.

## Mutations
- `PATCH /api/settings/notifications`

## Related code
- Page: [apps/admin/src/pages/SettingsPage.tsx](../../../apps/admin/src/pages/SettingsPage.tsx)
