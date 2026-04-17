# Admin — Login

![Login screen](../../screenshots/admin/01-login.png)

## Purpose
Authenticates admin and manager users into the Smart Attendance admin portal. Employees do not use this portal — they sign in on the mobile app.

## URL
`http://localhost:5173/` (dev) — the app renders the login page whenever no session is found.

## Fields
| Field | Required | Notes |
|-------|----------|-------|
| Email | yes | Must match an existing user with `admin` or `manager` role. |
| Password | yes | Minimum complies with `better-auth` policy. Seed default is `Password123!`. |

## Actions
- **Sign in** — submits credentials to `POST /api/auth/sign-in/email` (better-auth). On success, a session cookie is set and the app routes to the Dashboard.

## Error states
- Invalid credentials → inline error under the form.
- Network / 5xx → generic error toast.

## Default seed accounts
| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@company.com` | `Password123!` |
| Manager | `manager1@company.com` … `manager5@company.com` | `Password123!` |

## Related code
- Page: [apps/admin/src/pages/LoginPage.tsx](../../../apps/admin/src/pages/LoginPage.tsx)
- Auth provider: [apps/admin/src/providers/AuthProvider.tsx](../../../apps/admin/src/providers/AuthProvider.tsx)
