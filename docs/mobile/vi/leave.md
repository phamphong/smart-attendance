# Mobile — Nghỉ phép

![Leave](../../screenshots/mobile/04-leave.png)

## Mục đích
Xem quỹ phép còn lại, gửi yêu cầu nghỉ mới, và theo dõi trạng thái các yêu cầu đã gửi.

## Route
`/(app)/leave`

## Các phần

### Thẻ Leave Balance
Ba bộ đếm (đã dùng / tổng):
- **Annual** — vd. `11 / 12`
- **Sick** — vd. `5 / 5`
- **Personal** — vd. `3 / 3`

Quỹ `annual` được admin set riêng cho mỗi user; sick và personal mặc định theo chính sách công ty (thường 5 / 3).

### Nút Request Leave
Mở form [Request Leave](./request-leave.md).

### Danh sách Leave Requests
Theo thứ tự mới nhất, của chính nhân viên:
- Badge loại (Annual / Sick / Personal / Unpaid)
- Khoảng ngày (`Apr 14 – Apr 14, 2026`)
- Lý do
- Badge trạng thái (Pending / Approved / Rejected)

Bấm vào một yêu cầu mở sheet chi tiết:
- Yêu cầu **Pending** có thể hủy (`DELETE /api/leave-requests/:id`).
- **Approved/Rejected** chỉ đọc.

## API nguồn dữ liệu
- `GET /api/leave-requests/me`
- `GET /api/leave-balance/me`

## Code liên quan
- Screen: [apps/mobile/app/(app)/leave.tsx](../../../apps/mobile/app/(app)/leave.tsx)
