# Mobile — Profile

![Profile](../../screenshots/mobile/06-profile.png)

## Purpose
User account screen — shows identity, bound device info, personal notification preferences, and access to sign-out.

## Route
`/(app)/profile`

## Sections

### Identity card
Avatar (initials), display name, email, role pill.

### Device card
The device this account is bound to:
- Device name (e.g. `Macintosh`) — from `Device.modelName` on native, `navigator.platform` on web.
- Platform (`ANDROID` / `IOS` / `WEB`).
- Bind date (`Bound Apr 17, 2026`).

Unbinding is done from the admin portal (Employees → Edit → Unbind).

### Notification Settings matrix
Per-user overrides of the admin-level notification defaults. Each row is a notification type with three toggles: Push / In-App / Email. Saved via `PATCH /api/users/me/notification-preferences`.

Same notification types as admin Settings (Check-in Reminder, Check-out Reminder, Late Alert, Leave Status, Overtime, Streak Milestone, Report).

### (Scroll further)
- **Notifications** link — goes to the [Notifications](./notifications.md) screen.
- **Change password** — opens a mini-form that hits better-auth's password update.
- **Sign out** — clears the session and device binding header, routes to Login.

## Related code
- Screen: [apps/mobile/app/(app)/profile.tsx](../../../apps/mobile/app/(app)/profile.tsx)
