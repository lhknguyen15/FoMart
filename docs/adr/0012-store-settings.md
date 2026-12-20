# ADR-0012 · Cấu hình cửa hàng

Ngày 20/12/2026 · UC-11 · [Kế hoạch kiểm thử](../store-settings-test-plan.md)

## Quyết định

Giữ một dòng có sẵn trong `core.stores`. Chủ tiệm đọc và thay thế các trường được phép bằng GET và PUT tại `/api/stores/settings`. Ghi người thực hiện từ phiên đăng nhập và giờ UTC. Dùng `row_version` dạng Base64 khi đọc và điều kiện cập nhật của EF khi ghi. Nếu thiếu hoặc sai phiên bản, trả 409 và yêu cầu đọc lại. Không tự thử lại PUT khi mất kết nối. Không tạo thêm dòng hay migration.

GET công khai chỉ trả tên, địa chỉ, điện thoại và cờ có tài khoản hợp lệ. GET payment yêu cầu đăng nhập. Cả hai dùng cùng quy tắc kiểm tra thông tin nhận tiền. Chủ tiệm vẫn đọc được thông tin cũ chưa đầy đủ để sửa. Chỉ `payment: null` mới xóa cả ba trường ngân hàng. Máy chủ từ chối yêu cầu bỏ qua trường này.

## Hệ quả

Mở mã thanh toán phải chờ phản hồi mới. Thay đổi tài khoản không thay thế được mã đã gửi hoặc đang hiển thị trên máy khác. Quầy phải đóng và mở lại mã, đối chiếu người nhận trước khi giao dịch. FoMart không xác nhận tiền tự động.

Sau khi lưu, làm mới dữ liệu liên quan trên máy đang sửa. Quyền xem giá nhập được áp dụng khi đọc dữ liệu ở máy khác. Không có cơ chế đẩy thay đổi tức thời đến màn hình đang mở. Quyền này không cấp quyền xem báo cáo lãi hoặc giá trị tồn.
