# Admin — Dashboard

![Dashboard](../../screenshots/admin/02-dashboard.png)

## Mục đích
Tổng quan chấm công hôm nay toàn công ty (admin) hoặc toàn chi nhánh (manager), kèm xu hướng và xếp hạng.

## Phân quyền
- **Admin** — thấy tất cả chi nhánh tổng hợp (5 thẻ + trend + comparison + top branches).
- **Manager** — chỉ thấy chi nhánh của mình (4 thẻ + trend + bảng chấm công hôm nay + preview leaderboard).

## Các phần

### Thẻ thống kê
| Thẻ | Ý nghĩa |
|-----|---------|
| Total Employees | Tổng số user active trong phạm vi (admin = toàn hệ thống, manager = chi nhánh) |
| Present | Bản ghi `on_time` + `early_leave` hôm nay |
| Late | Bản ghi `late` hôm nay |
| Absent | Số vắng = dự kiến − present − late − on-leave (chỉ tính ngày làm việc) |
| On Time Rate | `present / (present + late + absent)` × 100 |

### Attendance Trend
Biểu đồ cột 7 ngày (Week) hoặc 30 ngày (Month). Xanh = đúng giờ, vàng = trễ, đỏ = vắng. Toggle Week/Month giữ nguyên trong session.

### Branch Comparison (chỉ admin)
Thanh tiến độ từng chi nhánh thể hiện tỉ lệ đúng giờ (`x/y`) hôm nay.

### Top Branches (chỉ admin)
Danh sách xếp hạng chi nhánh theo on-time rate kỳ hiện tại. Hạng 1 tô vàng.

### Today's Attendance (chỉ manager)
Bảng nhân viên với giờ check-in + badge trạng thái (Present / Late / Absent / Leave).

### Leaderboard Preview (chỉ manager)
Top 5 nhân viên theo điểm streak đúng giờ + đi đủ.

## API nguồn dữ liệu
- `GET /api/dashboard/today-summary[?branchId=…]`
- `GET /api/dashboard/trend?days=7|30`
- `GET /api/dashboard/branch-comparison`
- `GET /api/attendance?date=YYYY-MM-DD&branchId=…`
- `GET /api/users?branchId=…`

## Code liên quan
- Trang: [apps/admin/src/pages/DashboardPage.tsx](../../../apps/admin/src/pages/DashboardPage.tsx)
- Widgets: [apps/admin/src/components/dashboard](../../../apps/admin/src/components/dashboard)
