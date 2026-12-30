# Ca bán · kết quả ngày 30/12/2026

Bản nháp theo [kế hoạch D1–D5](sales-shifts-test-plan.md) trong #72. Cần chủ dự án xác nhận quy tắc và tự duyệt PR. Chưa áp dụng V011 lên database FoMart đang sử dụng.

## Hợp đồng và triển khai

- Áp dụng V011 sau V010 trước khi chạy API mới. Cập nhật quầy cùng API. Quầy cũ không gửi mã ca sẽ gặp 409 nếu người bán đang có ca mở. Các hóa đơn cũ giữ nguyên và được tính ngoài ca.
- GET /api/shifts trả 10 ca mỗi trang, dùng page, active và all. Chỉ chủ tiệm được dùng all=true và GET /api/shifts/outside?date=YYYY-MM-DD. Ngày nhận tiền tính theo UTC+7. GET /api/shifts/{id} trả số hiện tại, số bàn giao nếu đã đóng và các thay đổi.
- POST /api/shifts nhận id UUID. POST /api/shifts/{id}/close nhận closeId UUID, version của lần xem và reason khi đóng hộ. Nếu 409, tải lại và xác nhận lại. Không dùng doanh thu để suy ra số tiền trong két.
- Đơn trực tuyến phải khớp ca đang mở. Đơn ngoại tuyến có shiftId phải đúng người và giờ thu nằm trong khoảng từ lúc mở đến trước lúc đóng. Đơn ngoại tuyến thiếu mã tiếp tục ghi ngoài ca. Chỉ kiểm tra được hàng đợi trên máy đang sử dụng.

## Đã chạy

- Trước triển khai, commit 430c6fb có hai kiểm thử API lỗi 404 và kiểm thử giao diện chưa tìm thấy màn hình ca.
- SQL Server 2022 riêng qua Testcontainers, chạy chuỗi migration tới V011. Đã sửa lỗi biên dịch SQL khi tham chiếu cột mới trong cùng lô lệnh.
- 45/45 kiểm thử ShiftTests, PaymentTests và OfflineSaleTests. Sau khi bổ sung tình huống đồng thời, chạy lại riêng ShiftTests đạt 3/3, gồm hai tình huống đã tính ở lần trước.
- A01, A02, A04–A08 kiểm tra từng phần. Bao gồm phân quyền, mở đồng thời, gửi lại khi đóng, lý do đóng hộ, từ chối phiên bản cũ, đối chiếu ngoài ca, thanh toán muộn, hủy và đồng bộ lại. Bàn giao 220.000đ, hiện tại 280.000đ gồm 110.000đ tiền mặt và 170.000đ chuyển khoản.
- Vitest 10/10 trong shifts.component, offline-sales.component và cart-quantity.component. U02–U03 kiểm tra chặn xác nhận khi còn đơn trên máy, quay lại và yêu cầu xem lại sau 409.
- Playwright trên Chrome với API mô phỏng ở 360, 768 và 1280 px. Mở ca, xác nhận đóng, xem số bàn giao và bộ lọc ngoài ca. Không phát hiện tràn ngang ở hộp xác nhận và trang tất cả nhân viên.

## Còn chờ

- E01 với hai trình duyệt và API thật, tranh chấp lúc đóng với thanh toán SePay, đối chiếu báo cáo ngày và sổ kho. Chưa thử nâng cấp từ bản V010 chứa dữ liệu nghiệp vụ thực tế.
- A03, A09 và U04 với đổi PIN, khóa, đổi tài khoản hoặc đổi tên. Cần thử quầy mất mạng qua tải lại trang, thay đổi ca từ máy khác và chủ tiệm đóng hộ trên giao diện.
- Chưa nghiệm thu zoom 200%, bàn phím, trình đọc màn hình, tải lớn và toàn bộ hồi quy dự án.
