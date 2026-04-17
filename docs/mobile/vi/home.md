# Mobile — Trang chủ (Check-in / Check-out)

![Màn hình Home](../../screenshots/mobile/02-home.png)

## Mục đích
Màn hình chính nhân viên dùng mỗi ngày — hiển thị trạng thái hôm nay và nút check-in / check-out một chạm.

## Route
`/(app)/index`

## Các phần

### Lời chào
Chào theo thời điểm (Good morning / afternoon / evening) + tên người dùng, kèm ngày hôm nay.

### Thẻ Today's Status
| Trường | Giá trị |
|--------|---------|
| Pill trạng thái | `On Time` (xanh lá), `Late` (vàng), `Absent` (đỏ), `Leave` (xanh dương), hoặc `Pending` (xám). |
| Check In | Giờ check-in đầu tiên, hoặc placeholder `08:00 AM` khi chưa check-in. |
| Check Out | Giờ check-out cuối cùng, hoặc `—`. |
| Total | Số giờ làm = `checkout − checkin`. |

### Nút hành động chính
Đổi theo trạng thái:
- **Check In** (xanh dương) — chưa check-in hôm nay.
- **Check Out** (cam, như screenshot) — đã check-in, chưa check-out.
- **Already Checked Out** (disabled) — đã có cả hai.

Bấm sẽ gọi `POST /api/attendance/check-in` hoặc `POST /api/attendance/check-out`. Request kèm:
- Location method của chi nhánh (WiFi / GPS / cả hai)
- SSID WiFi hiện tại (từ `expo-network`) nếu cần
- Tọa độ GPS (từ `expo-location`) nếu cần
- Header device fingerprint

### Banner vị trí
Hiển thị một trong:
- `WiFi: <SSID>` — đang kết nối (màu xanh nếu SSID trong allowlist).
- `Outside geofence` — GPS không đạt.
- `Not in office network` — WiFi không đạt.

## Các tình huống bị từ chối
- Thiếu device fingerprint → server trả `400` với detail; client hiện toast.
- SSID không được phép → "Kết nối WiFi văn phòng trước khi chấm công."
- Ngoài geofence → "Bạn cách văn phòng XXm; cần nằm trong YY m."
- Đã check-in → nút đổi thành "Already Checked In Today".

## Code liên quan
- Screen: [apps/mobile/app/(app)/index.tsx](../../../apps/mobile/app/(app)/index.tsx)
- Location hook: [apps/mobile/src/hooks/useLocationCheck.ts](../../../apps/mobile/src/hooks/useLocationCheck.ts)
