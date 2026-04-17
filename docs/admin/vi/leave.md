# Admin — Nghỉ phép

![Quản lý nghỉ phép](../../screenshots/admin/06-leave.png)

## Mục đích
Duyệt / từ chối yêu cầu nghỉ phép do nhân viên gửi từ mobile.

## Phân quyền
- **Admin** — thấy yêu cầu từ tất cả chi nhánh.
- **Manager** — chỉ thấy yêu cầu của chi nhánh mình.

## Tab
| Tab | Nội dung |
|-----|----------|
| Pending | Yêu cầu chờ duyệt. Badge hiển thị số lượng. |
| All Requests | Toàn bộ lịch sử gồm Approved / Rejected / Cancelled. |

## Cột bảng
| Cột | Mô tả |
|-----|-------|
| Employee | Tên người gửi. |
| Type | `annual` / `sick` / `personal` / `unpaid` — pill màu. |
| Date Range | Bao gồm ngày bắt đầu–kết thúc. Nghỉ 1 ngày thì hai giá trị trùng nhau. |
| Reason | Lý do do nhân viên ghi (bắt buộc). |
| Status | `pending` / `approved` / `rejected` — badge màu. |
| Actions | Dấu ✓ xanh (duyệt) và ✗ đỏ (từ chối) — chỉ hiện ở tab Pending. |

## Mutation
- `PATCH /api/leave-requests/:id/approve`
- `PATCH /api/leave-requests/:id/reject`

Khi duyệt, các bản ghi chấm công trong khoảng ngày được đánh cờ `on_leave` (không tính Absent) và nếu là `annual` thì trừ vào hạn mức phép năm của nhân viên.

## Code liên quan
- Trang: [apps/admin/src/pages/LeavePage.tsx](../../../apps/admin/src/pages/LeavePage.tsx)
