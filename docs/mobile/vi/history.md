# Mobile — Lịch sử

![History](../../screenshots/mobile/03-history.png)

## Mục đích
Heat-map lịch tháng về chấm công của chính nhân viên. Giúp họ thấy streak bị đứt và gửi yêu cầu chấm công bù cho ngày đã miss.

## Route
`/(app)/history`

## Các phần

### Điều hướng tháng
Nút prev/next + nhãn tháng hiện tại.

### Nút "Chấm công bù"
Mở form [Manual Attendance](./manual-attendance.md) để gửi yêu cầu check-in hồi tố.

### Lưới lịch
Lưới 7 cột (Mon–Sun). Mỗi ô là một ngày trong tháng, tô màu theo trạng thái:

| Màu | Ý nghĩa |
|-----|---------|
| Xanh lá | `On Time` |
| Cam (viền) | `Early Leave` |
| Vàng | `Late` |
| Đỏ | `Absent` |
| Xanh dương | `Leave` (đã duyệt) |
| Xám | `Manual` (chấm công bù đã duyệt) |
| Trắng | Không có bản ghi (tương lai, cuối tuần, hoặc ngày nghỉ) |

Bấm một ngày sẽ mở sheet chi tiết với giờ check-in / check-out và trạng thái; với ngày làm việc chưa có bản ghi sẽ hiện nút "Request manual attendance".

### Chú thích
Các nút màu ở dưới lưới.

## API nguồn dữ liệu
- `GET /api/attendance/me?month=YYYY-MM`

## Code liên quan
- Screen: [apps/mobile/app/(app)/history.tsx](../../../apps/mobile/app/(app)/history.tsx)
- Form chấm bù: [apps/mobile/src/components/ManualAttendanceForm.tsx](../../../apps/mobile/src/components/ManualAttendanceForm.tsx)
