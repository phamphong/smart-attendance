# Admin — Nhân viên

![Danh sách nhân viên](../../screenshots/admin/04-employees.png)

## Mục đích
Quản lý toàn bộ user (admin / manager / employee): gán chi nhánh, đổi role, vô hiệu hóa, unbind thiết bị mobile.

## Phân quyền
- **Admin** — thấy tất cả user; bộ lọc Branch hiển thị.
- **Manager** — chỉ thấy user trong chi nhánh của mình; bộ lọc Branch ẩn.

## Bộ lọc
Ba dropdown kết hợp AND:
- Branch (chỉ admin)
- Role — `admin` / `manager` / `employee`
- Status — `active` / `inactive`

## Cột bảng
| Cột | Mô tả |
|-----|-------|
| Name | Tên hiển thị. |
| Email | Email đăng nhập (unique). |
| Code | Mã nhân viên (`EMP0001` …). |
| Role | Màu badge: admin = xanh dương, manager = vàng, employee = xám. |
| Branch | Resolve từ `branchId`; `—` nếu chưa gán. |
| Status | `Active` (xanh lá) / `Inactive` (đỏ). |
| Actions | Pencil để sửa. |

## Dialog Edit Employee
- **Name**, **Employee Code** (sửa được)
- **Role** — admin / manager / employee
- **Branch** — chọn chi nhánh hoặc "No Branch"
- **Status** — active / inactive
- **Bound Device** — hiển thị device fingerprint đã bind từ mobile. **Unbind** sẽ buộc nhân viên đăng ký lại thiết bị ở lần đăng nhập mobile kế tiếp. Xác nhận unbind không hoàn tác.

## Mutation
- `PATCH /api/users/:id`
- `DELETE /api/users/:id/device`

## Code liên quan
- Trang: [apps/admin/src/pages/EmployeesPage.tsx](../../../apps/admin/src/pages/EmployeesPage.tsx)
