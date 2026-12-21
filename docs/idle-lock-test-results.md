# UC-11 · Kết quả tự khóa phiên

Ngày 21/12/2026 · [Kế hoạch](idle-lock-test-plan.md) đã duyệt tại `6db4262` · [ADR-0013](adr/0013-idle-lock.md)

## Trước triển khai

Commit `e559973` đặt kiểm thử trước tính năng. 4 ca xUnit mới chưa đạt do thiếu idleLockMinutes và GET session trả 404. 6 ca cấu hình cũ đạt. 3 ca Vitest mới chưa có cảnh báo, thao tác tiếp tục và khả năng tách giỏ. Playwright có 6 ca mới chưa đạt do thiếu trường tự khóa, 30 ca cũ đạt. Điều chỉnh A03 của bộ cấu hình để mô phỏng client cũ bỏ trường idleLockMinutes theo D1, giữ kỳ vọng 15. A02 mới kiểm việc thay đổi có chủ đích.

## Sau triển khai tại `8670bd7`

- API và SQL riêng V001–V007 đạt 17/17 gồm IdleLockTests, StoreSettingsTests và StaffManagementTests. Kiểm tra cả hai vai trò, dữ liệu sai, cạnh tranh version, hết hạn khi giảm ngưỡng, không hồi sinh sau khi tăng, xoay token và từ chối phiên thiếu mốc. Dựng mốc cũ trực tiếp trong container để không phải chờ 15 phút.
- Vitest bổ sung U04, U05 sau bộ đầu. U04 bắt được lỗi mất biểu mẫu khi chuyển tab. Tách trang đăng nhập trong router thử để không lặp điều hướng. Hồi quy U14 mua hàng phát hiện việc cấp lại định danh phiên khi refresh, đã sửa. Lượt chạy song song có một ca nhận hàng chưa thấy nút Tạo nháp. Chạy riêng đạt 8/8. Hồi quy với hai worker đạt 224/224, build và lint đạt.
- Playwright Chrome với API thật và SQL tạm đạt 36/36 ở lượt đầu sau triển khai. E01, E02 và E04 chung một ca chờ thật với hai tab cùng phiên, phiên độc lập, mất mạng tới hạn rồi kiểm tra 401 và 200. E06 dùng đồng hồ trình duyệt ở 320, 390, 768, 1024 và 1440 px. Bổ sung E03 kiểm giỏ theo người và E05 khóa nhân viên khi đang cảnh báo ở lượt sau. JUnit của bộ chính ghi 38/38 đạt, trong đó 8 ca tự khóa.
- Chrome DevTools trên máy thử ở 320 px thấy GET session và settings trả 200 sau lượt tải bị hủy, console không có lỗi hay cảnh báo. Hộp thoại có tiêu điểm ở Tiếp tục làm việc, hai nút nằm trọn màn hình, đếm ngược và chuyển về Đăng nhập với thông báo khóa khi hết giờ.

## Chưa nghiệm thu đầy đủ

Not run cho một số biến thể, gồm điểm biên chính xác một mili giây bằng đồng hồ API giả, nâng cấp có phiên cũ rồi khởi động lại API, đồng thời nhiều tab xoay refresh trên thiết bị thiếu Web Locks, kiểm đủ từng loại thao tác và camera, đối chiếu toàn bộ chứng từ khi đang ghi, zoom 200%, thiết bị thật, trình đọc màn hình và đánh giá riêng bằng Computer Use. Thử nghiệm không ghi vào database kinh doanh.
