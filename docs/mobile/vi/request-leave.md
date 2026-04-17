# Mobile — Tạo yêu cầu nghỉ phép

![Request Leave form](../../screenshots/mobile/09-request-leave.png)

## Mục đích
Form gửi yêu cầu nghỉ phép, chờ manager / admin duyệt.

## Lối vào
Màn Leave → nút **Request Leave**.

## Trường nhập
| Trường | Bắt buộc | Ghi chú |
|--------|----------|---------|
| Leave Type | có | Pill chọn: `Annual`, `Sick`, `Personal`, `Unpaid`. Mặc định `Annual`. |
| Start Date | có | `YYYY-MM-DD`; mặc định hôm nay. |
| End Date | có | `YYYY-MM-DD`; phải ≥ start. Nghỉ 1 ngày thì hai ngày bằng nhau. |
| Reason | có | Lý do tự do. |

## Validation (client + server)
- Start ≤ End.
- Start không được sớm hơn hôm nay trừ đi giới hạn back-dating (mặc định `0` — không cho back-date).
- Với `Annual`, tổng ngày xin phải nằm trong quỹ còn lại.
- Với `Sick`, vượt cap chính sách sẽ chuyển sang `Unpaid` (hiện hint thông báo).

## Hành động
- **Cancel** — đóng sheet.
- **Submit Leave Request** — `POST /api/leave-requests`. Sau đó xuất hiện ở tab Leave của nhân viên với trạng thái `Pending`.

## Sau khi gửi
- Yêu cầu hiện ở admin → Leave → tab Pending của manager chi nhánh.
- Thông báo push `Leave Status` kích hoạt khi duyệt / từ chối.
- Quỹ phép năm bị trừ khi duyệt, không phải khi gửi.

## Code liên quan
- Screen: [apps/mobile/app/(app)/leave.tsx](../../../apps/mobile/app/(app)/leave.tsx) (form inline)
