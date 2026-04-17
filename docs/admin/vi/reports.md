# Admin — Báo cáo

![Báo cáo](../../screenshots/admin/09-reports.png)

## Mục đích
Tạo báo cáo chấm công tải xuống, cấu hình lịch chạy định kỳ, và xem lịch sử export.

## Phân quyền
Admin + Manager (báo cáo của manager tự giới hạn trong chi nhánh của họ).

## Tab

### Generate
Tạo báo cáo tức thì.
- **Start Date / End Date** — khoảng ngày bao gồm.
- **Branch (optional)** — `All Branches` hoặc cụ thể (chỉ admin).
- **Format** — `Excel (.xlsx)`, `CSV`, hoặc `PDF`.
- **Generate Report** — đẩy job BullMQ; khi xong file xuất hiện ở tab History (và gửi email nếu SMTP đã cấu hình).

### Schedules
Báo cáo định kỳ:
- **Name**, **Cron Expression** (5 trường), **Recipients** (email, cách nhau dấu phẩy), **Branch** + **Format**.
- Toggle bật/tắt.
- Hiển thị thời điểm chạy tiếp theo.

### History
Danh sách báo cáo đã tạo theo thứ tự thời gian, trạng thái (`queued` / `running` / `ready` / `failed`) + link tải khi sẵn sàng. Job lỗi hiển thị message.

## Mutation
- `POST /api/reports/generate`
- `POST /api/reports/schedules`, `PATCH /api/reports/schedules/:id`, `DELETE /api/reports/schedules/:id`
- `GET /api/reports/history`
- `GET /api/reports/:id/download`

## Code liên quan
- Trang: [apps/admin/src/pages/ReportsPage.tsx](../../../apps/admin/src/pages/ReportsPage.tsx)
