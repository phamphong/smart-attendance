# Admin — Ngày đặc biệt

![Ngày đặc biệt](../../screenshots/admin/07-special-days.png)

## Mục đích
Khai báo ngày nghỉ lễ, sự kiện công ty, và các ngày làm việc đặc biệt. Luật chấm công và tính vắng sẽ tuân theo danh sách này.

## Phân quyền
Chỉ admin.

## Cột bảng
| Cột | Mô tả |
|-----|-------|
| Date | Một ngày cụ thể. |
| Title | Tên hiển thị (vd. `Tết Dương Lịch`). |
| Type | `HOLIDAY` — nghỉ / `EVENT` — chỉ thông báo / `HALF_DAY` — làm nửa ngày. |
| Scope | `GLOBAL` (áp dụng mọi chi nhánh) hoặc `BRANCH` (một chi nhánh). |
| Description | Mô tả tự do (tùy chọn). |
| Actions | Pencil (sửa) / Trash (xóa). |

## Dialog Add Special Day
- **Date** — một ngày.
- **Title** — bắt buộc.
- **Type** — holiday / event / half-day.
- **Scope** — global hoặc chi nhánh cụ thể.
- **Description** — tùy chọn.

## Mutation
- `POST /api/special-days`
- `PATCH /api/special-days/:id`
- `DELETE /api/special-days/:id`

## Tác động lên chấm công
- `HOLIDAY` (global hoặc theo branch): mobile vẫn có thể check-in, nhưng không ghi `absent` và dashboard bỏ qua ngày đó hoàn toàn.
- `EVENT`: chỉ là metadata — không thay đổi luật chặn.
- `HALF_DAY`: giờ check-out dự kiến chuyển sang giá trị half-day trong lịch chi nhánh.

## Code liên quan
- Trang: [apps/admin/src/pages/SpecialDaysPage.tsx](../../../apps/admin/src/pages/SpecialDaysPage.tsx)
