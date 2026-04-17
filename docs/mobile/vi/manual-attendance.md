# Mobile — Chấm công bù

![Manual Attendance](../../screenshots/mobile/08-manual-attendance.png)

## Mục đích
Cho phép nhân viên gửi check-in/out hồi tố cho ngày thực sự có mặt nhưng không thể dùng check-in tiêu chuẩn (hết pin, mạng chập, …). Yêu cầu sẽ gửi lên manager duyệt.

## Lối vào
Màn History → nút **Chấm công bù** ở trên cùng.

## Trường nhập
| Trường | Định dạng | Bắt buộc | Ghi chú |
|--------|-----------|----------|---------|
| Date | `YYYY-MM-DD` | có | Phải là ngày quá khứ (hôm nay trở về trước). Không được rơi vào ngày không làm việc hoặc ngày đã có bản ghi. |
| Check-in Time | `HH:MM` (24h) | có | Mặc định `09:00`. |
| Check-out Time | `HH:MM` (24h) | có | Mặc định `18:00`. Phải sau check-in. |
| Reason | Text | có | Mô tả vì sao không thể chấm công bình thường. |

## Hành động
- **Cancel** — đóng sheet.
- **Submit Request** — `POST /api/attendance/manual-request`. Thành công sẽ xuất hiện trong danh sách Attendance bên admin với `manualStatus: pending`.

## Luồng duyệt
1. Manager (hoặc admin cho HQ) thấy request ở admin → Attendance (dùng checkbox `Manual entries only`).
2. Duyệt sẽ ghi bản ghi attendance với `method: manual`, `status` tính lại từ giờ đã khai so với lịch chi nhánh.
3. Từ chối sẽ xoá request; nhân viên có thể gửi lại với thông tin đã chỉnh.

## Code liên quan
- Component: [apps/mobile/src/components/ManualAttendanceForm.tsx](../../../apps/mobile/src/components/ManualAttendanceForm.tsx)
