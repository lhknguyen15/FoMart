# ADR 0018 · Duyệt ngoại lệ tiền mặt ngoại tuyến

Ngày 25/12/2026. Bổ sung cho [ADR 0017](0017-offline-sales.md).

## Quyết định

Chủ tiệm dùng chính trình duyệt đã lưu hóa đơn. Màn hình Nhân viên đọc hàng đợi của chủ đang đăng nhập và các nhân viên trong danh sách máy chủ theo cùng nguồn API. Không tự gửi đơn của tài khoản khác. Không đưa giao dịch chuyển khoản hoặc yêu cầu chỉ tra cứu vào luồng duyệt.

API nhận mã người bán, lý do và nội dung hóa đơn ban đầu. Máy chủ kiểm tra vai trò chủ tiệm từ phiên. Chỉ xử lý ngoại lệ giá hoặc người lập hiện bị khóa. Không cần mở khóa tài khoản. Giá từng dòng phải trùng giá hiện tại hoặc có hiệu lực trong khoảng 24 giờ trước lúc bán đến lúc bán. Trong trường hợp sau, đối chiếu giá cũ tại lần thay đổi đầu tiên kể từ đầu khoảng hoặc giá mới được ghi trong khoảng. Giới hạn này dựa trên hạn danh mục ngoại tuyến. Không thay đổi giá niêm yết.

V010 tạo bảng riêng sales.offline_approvals. Khóa chính là mã hóa đơn, người duyệt lấy từ phiên. Người bán gốc vẫn nằm trên hóa đơn. Ghi quyết định cùng giao dịch hóa đơn và kho, cấm role fomart_app sửa hoặc xóa quyết định. Gửi lại cùng mã và nội dung trả hóa đơn đã có, không thay thế quyết định trước. Máy khách chỉ dọn bản trùng khớp đã thanh toán.

## Giới hạn

Dữ liệu IndexedDB và giờ máy do thiết bị cung cấp. Lịch sử giá chỉ xác nhận mức giá đã tồn tại, không chứng minh người bán đã thu tiền hoặc danh tính của người thao tác lúc mất mạng. Chủ tiệm phải đối chiếu thực tế trước khi duyệt. Phiên bản này lưu nhật ký tại SQL, chưa có màn hình tra cứu lịch sử duyệt. Chưa giải quyết đổi quy đổi, đổi vị trí hoặc lô hết hạn bằng ngoại lệ.
