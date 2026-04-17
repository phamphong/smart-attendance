# Admin — Branches

![Branches list](../../screenshots/admin/03-branches.png)

## Purpose
CRUD for physical branches / offices, including the rules the mobile app uses to allow check-in (WiFi allowlist, GPS geofence, work schedule).

## Access
Admin only. Managers cannot reach this page.

## Table columns
| Column | Description |
|--------|-------------|
| Name | Display name (e.g. `Chi nhánh Quận 1`). |
| Address | Free-text. |
| Location Method | `WIFI_ONLY`, `GPS_ONLY`, or `BOTH` — determines check-in gating on the mobile app. |
| Employees | Count of users whose `branchId` equals this row. |
| Actions | Pencil (edit) / Trash (delete). |

Clicking any row also opens the edit dialog.

## Add Branch dialog
- **Name** + **Address** (required)
- **Latitude / Longitude** (decimal) — required if `GPS_ONLY` or `BOTH`.
- **Geofence Radius** — metres (default `100`).
- **Location Method** — `wifi_only` / `gps_only` / `both`.
- **Work Schedule** — per weekday: checkbox (is workday?), start time, end time.

## Edit Branch dialog
Same fields as Add, plus:
- **WiFi Configurations** — allowlist of SSID (+ optional BSSID). Mobile check-in is rejected if the device's connected SSID is not listed (when Location Method includes WiFi).

## Mutations
- `POST /api/branches`
- `PATCH /api/branches/:id`
- `DELETE /api/branches/:id` — confirm dialog; irreversible.

## Related code
- Page: [apps/admin/src/pages/BranchesPage.tsx](../../../apps/admin/src/pages/BranchesPage.tsx)
