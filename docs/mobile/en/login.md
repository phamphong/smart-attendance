# Mobile — Login

![Login screen](../../screenshots/mobile/01-login.png)

## Purpose
Authenticates an employee on the mobile app and binds the device fingerprint to their account (one-device-per-user policy).

## Route
`/(auth)/login` — the `AuthGuard` redirects every unauthenticated navigation here.

## Fields
| Field | Required | Notes |
|-------|----------|-------|
| Email | yes | Must match an existing `employee`, `manager`, or `admin` user. |
| Password | yes | Seed default is `Password123!`. |

## Actions
- **Sign In** — calls `POST /api/auth/sign-in/email`. On success:
  1. Session cookie + token stored in `expo-secure-store`.
  2. Device fingerprint is computed (`expo-device` + model + a stable install id) and sent to `POST /api/devices/bind`.
  3. If the user already has a different bound device, the API returns `409 DEVICE_BINDING_CONFLICT` and login fails — the admin must unbind the old device first (see admin Employees page).
  4. Expo push token is registered.
  5. App routes to Home.

## Error states
- **Invalid credentials** → inline message.
- **Device conflict** → alert with a hint to contact admin.
- **Network** → toast.

## Related code
- Screen: [apps/mobile/app/(auth)/login.tsx](../../../apps/mobile/app/(auth)/login.tsx)
- Device fingerprint: [apps/mobile/src/lib/device.ts](../../../apps/mobile/src/lib/device.ts)
- Auth context: [apps/mobile/src/context/AuthContext.tsx](../../../apps/mobile/src/context/AuthContext.tsx)
