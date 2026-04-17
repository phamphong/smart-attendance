# Admin — Chi nhánh

![Danh sách chi nhánh](../../screenshots/admin/03-branches.png)

## Mục đích
CRUD chi nhánh / văn phòng, kèm quy tắc mà app mobile dùng để cho phép chấm công (WiFi allowlist, GPS geofence, lịch làm việc).

## Phân quyền
Chỉ admin. Manager không vào được trang này.

## Cột bảng
| Cột | Mô tả |
|-----|-------|
| Name | Tên hiển thị (vd. `Chi nhánh Quận 1`). |
| Address | Địa chỉ tự do. |
| Location Method | `WIFI_ONLY`, `GPS_ONLY`, hoặc `BOTH` — quyết định luật chặn chấm công trên mobile. |
| Employees | Số user có `branchId` khớp chi nhánh này. |
| Actions | Pencil (sửa) / Trash (xóa). |

Click vào dòng cũng mở dialog sửa.

## Dialog Add Branch
- **Name** + **Address** (bắt buộc)
- **Latitude / Longitude** (thập phân) — bắt buộc nếu dùng `GPS_ONLY` hoặc `BOTH`.
- **Geofence Radius** — mét (mặc định `100`).
- **Location Method** — `wifi_only` / `gps_only` / `both`.
- **Work Schedule** — theo từng thứ: checkbox (có phải ngày làm?), giờ bắt đầu, giờ kết thúc.

## Dialog Edit Branch
Đủ các trường như Add, thêm:
- **WiFi Configurations** — allowlist SSID (+ BSSID tùy chọn). Mobile sẽ chặn check-in nếu SSID đang kết nối không có trong list (khi Location Method dùng WiFi).

## Mutation
- `POST /api/branches`
- `PATCH /api/branches/:id`
- `DELETE /api/branches/:id` — có dialog xác nhận; không hoàn tác.

## Code liên quan
- Trang: [apps/admin/src/pages/BranchesPage.tsx](../../../apps/admin/src/pages/BranchesPage.tsx)
