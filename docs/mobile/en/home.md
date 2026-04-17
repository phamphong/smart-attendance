# Mobile — Home (Check-in / Check-out)

![Home screen](../../screenshots/mobile/02-home.png)

## Purpose
The primary screen employees use every day — displays their status for today and provides the one-tap Check-in / Check-out action.

## Route
`/(app)/index`

## Sections

### Greeting
Time-of-day greeting (Good morning / afternoon / evening) + the user's display name, followed by today's full date.

### Today's Status card
| Field | Value |
|-------|-------|
| Status pill | `On Time` (green), `Late` (yellow), `Absent` (red), `Leave` (blue), or `Pending` (gray). |
| Check In | First check-in time, or `08:00 AM` placeholder before check-in. |
| Check Out | Last check-out time, or `—`. |
| Total | Total worked hours computed as `checkout − checkin`. |

### Primary action button
Changes based on current state:
- **Check In** (blue) — user hasn't checked in yet today.
- **Check Out** (orange, in screenshot) — already checked in, not yet out.
- **Already Checked Out** (disabled) — both events logged.

Tapping fires `POST /api/attendance/check-in` or `POST /api/attendance/check-out`. The request carries:
- Branch's active location method (WiFi / GPS / both)
- Current WiFi SSID (from `expo-network`) if applicable
- GPS coordinates (from `expo-location`) if applicable
- Device fingerprint header

### Location banner
Shows one of:
- `WiFi: <SSID>` — currently connected (green if SSID is in branch allowlist).
- `Outside geofence` — GPS check failed.
- `Not in office network` — WiFi check failed.

## Rejection scenarios
- No device fingerprint → server returns `400` with detail; client surfaces the error toast.
- SSID not allowed → "Connect to an approved office WiFi before checking in."
- Outside geofence → "You are XXm from the office; must be within YY m."
- Already checked in → button disables with "Already Checked In Today".

## Related code
- Screen: [apps/mobile/app/(app)/index.tsx](../../../apps/mobile/app/(app)/index.tsx)
- Location hook: [apps/mobile/src/hooks/useLocationCheck.ts](../../../apps/mobile/src/hooks/useLocationCheck.ts)
