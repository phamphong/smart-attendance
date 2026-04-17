# Mobile — Bảng xếp hạng

![Leaderboard](../../screenshots/mobile/05-leaderboard.png)

## Mục đích
Tạo động lực — hiển thị thứ hạng của nhân viên trong chi nhánh kèm streak cá nhân và các badge đạt được.

## Route
`/(app)/leaderboard`

## Các phần

### Toggle kỳ
`This Week` / `This Month` — chuyển khoảng tính streak và refetch xếp hạng.

### Thẻ My Streaks
Hai bộ đếm:
- **Days On-time** — số ngày làm việc liên tiếp check-in `on_time`.
- **Days Full-time** — số ngày liên tiếp có đủ check-in + check-out.

Mỗi bộ đếm có icon (lửa / sao) và reset khi có ngày vi phạm.

### Bảng Branch Leaderboard
Top 5 nhân viên trong chi nhánh:
- Hạng (emoji cúp/huy chương cho top 1–3).
- Tên (thêm `(You)` và highlight cho user hiện tại).
- Cột on-time streak (icon lửa).
- Cột full-time streak (icon sao).
- Score — điểm tổng hợp dùng để sort.

### Thẻ My Badges
Grid badge đạt được. Empty state: "No badges earned yet. Keep it up!"

Ngưỡng badge (mặc định):
| Badge | Điều kiện |
|-------|-----------|
| 5-day streak | On-time ≥ 5 ngày liên tiếp |
| 10-day streak | On-time ≥ 10 ngày liên tiếp |
| 30-day streak | On-time ≥ 30 ngày liên tiếp |
| Full-time week | Full-time ≥ 5 ngày |
| Perfect month | Full-time ≥ 30 ngày |

## API nguồn dữ liệu
- `GET /api/leaderboard/branch/:branchId?period=week|month`
- `GET /api/leaderboard/me/streaks`
- `GET /api/leaderboard/me/badges`

## Code liên quan
- Screen: [apps/mobile/app/(app)/leaderboard.tsx](../../../apps/mobile/app/(app)/leaderboard.tsx)
