# Mobile — Hồ sơ

![Profile](../../screenshots/mobile/06-profile.png)

## Mục đích
Trang tài khoản — hiển thị danh tính, thông tin thiết bị đã bind, tuỳ chọn thông báo cá nhân, và lối ra đăng xuất.

## Route
`/(app)/profile`

## Các phần

### Thẻ danh tính
Avatar (chữ cái đầu), tên hiển thị, email, pill vai trò.

### Thẻ Device
Thiết bị đang bind với tài khoản:
- Tên thiết bị (vd. `Macintosh`) — từ `Device.modelName` trên native, `navigator.platform` trên web.
- Nền tảng (`ANDROID` / `IOS` / `WEB`).
- Ngày bind (`Bound Apr 17, 2026`).

Unbind thực hiện từ cổng admin (Employees → Edit → Unbind).

### Matrix Notification Settings
Override thông báo ở cấp user so với mặc định của admin. Mỗi hàng là một loại thông báo với 3 toggle: Push / In-App / Email. Lưu qua `PATCH /api/users/me/notification-preferences`.

Cùng loại thông báo với admin Settings (Check-in Reminder, Check-out Reminder, Late Alert, Leave Status, Overtime, Streak Milestone, Report).

### (Kéo xuống)
- Link **Notifications** — chuyển sang màn [Notifications](./notifications.md).
- **Change password** — mở mini-form gọi better-auth update password.
- **Sign out** — xóa session + header device binding, quay về Login.

## Code liên quan
- Screen: [apps/mobile/app/(app)/profile.tsx](../../../apps/mobile/app/(app)/profile.tsx)
