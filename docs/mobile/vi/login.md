# Mobile — Đăng nhập

![Màn hình đăng nhập](../../screenshots/mobile/01-login.png)

## Mục đích
Xác thực nhân viên trên mobile và bind device fingerprint vào account (chính sách 1 thiết bị / 1 user).

## Route
`/(auth)/login` — `AuthGuard` điều hướng mọi phiên chưa đăng nhập về đây.

## Trường nhập
| Trường | Bắt buộc | Ghi chú |
|--------|----------|---------|
| Email | có | Phải là user `employee`, `manager`, hoặc `admin`. |
| Password | có | Mặc định seed là `Password123!`. |

## Hành động
- **Sign In** — gọi `POST /api/auth/sign-in/email`. Thành công sẽ:
  1. Lưu session cookie + token vào `expo-secure-store`.
  2. Tính device fingerprint (`expo-device` + model + install id cố định) và gửi `POST /api/devices/bind`.
  3. Nếu user đã bind thiết bị khác, API trả `409 DEVICE_BINDING_CONFLICT` và đăng nhập fail — cần admin unbind ở trang Employees.
  4. Đăng ký Expo push token.
  5. Điều hướng tới Home.

## Trạng thái lỗi
- **Sai thông tin** → message inline.
- **Xung đột thiết bị** → alert gợi ý liên hệ admin.
- **Lỗi mạng** → toast.

## Code liên quan
- Screen: [apps/mobile/app/(auth)/login.tsx](../../../apps/mobile/app/(auth)/login.tsx)
- Device fingerprint: [apps/mobile/src/lib/device.ts](../../../apps/mobile/src/lib/device.ts)
- Auth context: [apps/mobile/src/context/AuthContext.tsx](../../../apps/mobile/src/context/AuthContext.tsx)
