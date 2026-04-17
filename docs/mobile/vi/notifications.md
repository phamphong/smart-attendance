# Mobile — Thông báo

![Notifications](../../screenshots/mobile/07-notifications.png)

## Mục đích
Inbox thông báo in-app (trạng thái phép, late alert, streak milestone, báo cáo sẵn sàng, …). Bấm từng item để đánh dấu đã đọc.

## Route
`/(app)/notifications`

## Các phần (dự kiến)
- **Banner chưa đọc** — "X unread notifications — tap to mark read" ở trên cùng khi `unreadCount > 0`.
- **Danh sách** — theo thứ tự thời gian; mỗi hàng có icon, tiêu đề, trích nội dung, thời gian tương đối, chấm xanh nếu chưa đọc.
- **Empty state** — placeholder khi inbox rỗng.

## API nguồn dữ liệu
- `GET /api/notifications/me`
- `PATCH /api/notifications/:id/read`

## Mark-as-read
Bấm item chưa đọc sẽ gọi `PATCH /api/notifications/:id/read` và tắt chấm xanh (optimistic).

## Lỗi đã biết

> **Runtime error: `notifications?.filter is not a function`**
> Screenshot cho thấy overlay lỗi của Expo dev. Nguyên nhân: API trả về wrapper chuẩn `{ data: [...], meta, error }` (theo quy ước `CLAUDE.md`) nhưng màn hình dùng thẳng response như array. Fix: unwrap `.data` trong query của [apps/mobile/app/(app)/notifications.tsx:138](../../../apps/mobile/app/(app)/notifications.tsx). Ghi nhận là follow-up.

## Code liên quan
- Screen: [apps/mobile/app/(app)/notifications.tsx](../../../apps/mobile/app/(app)/notifications.tsx)
- Đăng ký push: [apps/mobile/src/lib/push.ts](../../../apps/mobile/src/lib/push.ts)
