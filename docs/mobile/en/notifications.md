# Mobile — Notifications

![Notifications](../../screenshots/mobile/07-notifications.png)

## Purpose
Inbox of in-app notifications (leave status, late alerts, streak milestones, report-ready, etc.). Each item is tappable to mark read.

## Route
`/(app)/notifications`

## Sections (expected)
- **Unread banner** — "X unread notifications — tap to mark read" at the top when `unreadCount > 0`.
- **List** — chronological; each row has an icon, title, body snippet, relative time, and a blue dot for unread.
- **Empty state** — friendly placeholder when inbox is empty.

## Data sources
- `GET /api/notifications/me`
- `PATCH /api/notifications/:id/read`

## Mark-as-read
Tapping an unread item fires `PATCH /api/notifications/:id/read` and optimistically clears the dot.

## Known bug

> **Runtime error: `notifications?.filter is not a function`**
> The screenshot shows the Expo dev error overlay. The issue is that the API returns the standard wrapper `{ data: [...], meta, error }` (per `CLAUDE.md` convention) but the screen treats the full response as an array. Fix: unwrap `.data` in the query function in [apps/mobile/app/(app)/notifications.tsx:138](../../../apps/mobile/app/(app)/notifications.tsx). Tracked as a follow-up.

## Related code
- Screen: [apps/mobile/app/(app)/notifications.tsx](../../../apps/mobile/app/(app)/notifications.tsx)
- Push registration: [apps/mobile/src/lib/push.ts](../../../apps/mobile/src/lib/push.ts)
