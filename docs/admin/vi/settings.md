# Admin — Cài đặt

![Settings](../../screenshots/admin/10-settings.png)

## Mục đích
Cấu hình hệ thống cho kênh gửi thông báo. Chỉ admin.

## Các phần

### Notification Preferences
Ma trận loại thông báo × kênh gửi.

Loại thông báo:
- **Check-in Reminder** — push trước giờ làm nếu nhân viên chưa check-in.
- **Check-out Reminder** — push cuối ngày nếu nhân viên chưa check-out.
- **Late Alert** — gửi cho nhân viên (và hộp thư manager) khi check-in bị `late`.
- **Leave Status** — khi yêu cầu phép được duyệt / từ chối.
- **Overtime** — khi check-out vượt giờ làm một ngưỡng nhất định.
- **Streak Milestone** — badge khi đạt streak 5/10/30/60 ngày.
- **Report** — khi báo cáo tạo xong hoặc theo lịch sẵn sàng.

Kênh (toggle theo hàng):
- **Push** — Expo push tới thiết bị mobile đã bind.
- **In-App** — hiển thị ở màn Notifications trên mobile.
- **Email** — gửi qua SMTP đã cấu hình bên dưới.

### Channel Configuration
Tóm tắt chỉ đọc các integration:
- **Email (SMTP)** — đọc từ env (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`).
- **Slack Webhook** — nếu có `SLACK_WEBHOOK_URL`.
- **Expo Push** — luôn bật; dùng `expo-server-sdk`.

Thay đổi credential phải restart server mới có hiệu lực.

## Mutation
- `PATCH /api/settings/notifications`

## Code liên quan
- Trang: [apps/admin/src/pages/SettingsPage.tsx](../../../apps/admin/src/pages/SettingsPage.tsx)
