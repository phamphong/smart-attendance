# Admin — Bảng xếp hạng

![Leaderboard](../../screenshots/admin/08-leaderboard.png)

## Mục đích
Xếp hạng nhân viên theo chi nhánh hoặc toàn hệ thống dựa trên hiệu suất chấm công (streak đúng giờ, streak đi đủ, score tổng).

## Phân quyền
- **Admin** — cả hai tab (Branch Rankings cho chi nhánh bất kỳ + System Rankings toàn bộ).
- **Manager** — chỉ Branch Rankings, giới hạn trong chi nhánh mình.

## Bộ điều khiển
- **Dropdown kỳ** (góc trên bên phải) — `Current Month`, `Previous Month`, `Last 7 Days`, …
- **Tab** — Branch Rankings / System Rankings.
- **Dropdown chi nhánh** (admin, tab Branch) — chọn chi nhánh.

## Cột bảng
| Cột | Mô tả |
|-----|-------|
| # | Hạng. |
| Employee | Tên nhân viên. |
| On-time Streak | Số ngày liên tiếp check-in `on_time`. |
| Full-time Streak | Số ngày liên tiếp ghi nhận cả check-in lẫn check-out. |
| Score | Điểm tổng hợp dùng để sắp xếp. |

## Luật streak
- Streak reset khi nhân viên `late`, `absent`, hoặc thiếu check-out (cho full-time streak).
- Ngày có cờ `on_leave` hoặc rơi vào ngày nghỉ lễ sẽ **tạm dừng** streak chứ không reset.

## API nguồn dữ liệu
- `GET /api/leaderboard/branch/:branchId?period=…`
- `GET /api/leaderboard/system?period=…`

## Code liên quan
- Trang: [apps/admin/src/pages/LeaderboardPage.tsx](../../../apps/admin/src/pages/LeaderboardPage.tsx)
