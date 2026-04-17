# Admin — Chấm công

![Danh sách chấm công](../../screenshots/admin/05-attendance.png)

## Mục đích
Xem chi tiết bản ghi chấm công: ai check-in, lúc nào, bằng phương thức gì, trạng thái ra sao.

## Phân quyền
- **Admin** — toàn bộ chi nhánh; dropdown Branch để lọc.
- **Manager** — tự giới hạn theo chi nhánh của mình.

## Bộ điều khiển
| Control | Mô tả |
|---------|-------|
| Date | Mặc định hôm nay; chọn ngày bất kỳ. |
| Branch | Admin: `All Branches` hoặc cụ thể. Ẩn với manager. |
| Manual entries only | Bật để chỉ xem các yêu cầu chấm công bù. |

## Cột bảng
| Cột | Mô tả |
|-----|-------|
| Employee | Tên (fallback userId nếu không resolve được). |
| Check In | Thời điểm check-in đầu ngày, giờ địa phương. `—` nếu không có. |
| Check Out | Check-out cuối cùng, giờ địa phương. `—` nếu chưa đóng. |
| Status | `on_time` / `late` / `early_leave` / `absent` — badge màu. |
| Method | `wifi` / `gps` / `manual`. |
| Manual | Nếu bản ghi sinh từ yêu cầu chấm bù: Pending / Approved / Rejected + link. |

## API nguồn dữ liệu
- `GET /api/attendance?date=YYYY-MM-DD&branchId=…&manualOnly=…`

## Lưu ý
Nhân viên không check-in trong ngày làm việc sẽ hiện `absent`. Ngày không làm việc (theo lịch chi nhánh + special day toàn cục) không tính vào expected count.

## Code liên quan
- Trang: [apps/admin/src/pages/AttendancePage.tsx](../../../apps/admin/src/pages/AttendancePage.tsx)
