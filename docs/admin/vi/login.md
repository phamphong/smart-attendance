# Admin — Đăng nhập

![Màn hình đăng nhập](../../screenshots/admin/01-login.png)

## Mục đích
Xác thực tài khoản admin và manager vào cổng quản trị Smart Attendance. Nhân viên không dùng cổng này — họ đăng nhập ở ứng dụng mobile.

## URL
`http://localhost:5173/` (dev) — app hiển thị trang đăng nhập khi chưa có phiên.

## Trường nhập
| Trường | Bắt buộc | Ghi chú |
|--------|----------|---------|
| Email | có | Phải là user có role `admin` hoặc `manager`. |
| Password | có | Tuân thủ chính sách của `better-auth`. Mặc định seed là `Password123!`. |

## Hành động
- **Sign in** — gửi credentials tới `POST /api/auth/sign-in/email` (better-auth). Thành công sẽ set session cookie và điều hướng về Dashboard.

## Trạng thái lỗi
- Sai thông tin → hiện lỗi inline dưới form.
- Lỗi mạng / 5xx → toast chung.

## Tài khoản seed mặc định
| Vai trò | Email | Mật khẩu |
|---------|-------|----------|
| Admin | `admin@company.com` | `Password123!` |
| Manager | `manager1@company.com` … `manager5@company.com` | `Password123!` |

## Code liên quan
- Trang: [apps/admin/src/pages/LoginPage.tsx](../../../apps/admin/src/pages/LoginPage.tsx)
- Auth provider: [apps/admin/src/providers/AuthProvider.tsx](../../../apps/admin/src/providers/AuthProvider.tsx)
