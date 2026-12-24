# 0015 · Cập nhật tồn và hóa đơn giữa các quầy

24/12/2026 · Đã duyệt [D1–D6 tại cc3f1bb](../realtime-sync-test-plan.md). Liên quan [phiên đăng nhập](0013-idle-lock.md), [tự bù](0014-stock-transfers.md) và [SePay](0004-sepay-transfer-confirmation.md).

## Quyết định

Mỗi tab có phiên đăng nhập mở một kết nối SignalR tới `/api/hubs/changes`. Dùng Long Polling qua proxy HTTP đang có để gửi JWT bằng header Authorization. Proxy cần chuyển tiếp GET, POST và DELETE dưới đường dẫn này. Máy chủ không nhận lệnh nghiệp vụ qua hub. Các API HTTP tiếp tục kiểm tra quyền và trạng thái chứng từ.

Một giao dịch có thể lưu nhiều lần, đặc biệt khi bán có tự bù. UnitOfWork nhận diện dòng StockMove mới và Sale được thêm hoặc sửa. WriteScope gom cờ đến khi commit thành công. Trường hợp lưu trực tiếp như tạo hóa đơn chờ phát sau khi SaveChanges thành công. Các thao tác SQL ngoài UnitOfWork không có thông báo tức thời.

Sự kiện `DataChanged` mang một đối tượng gồm `stock` và `sales`. Không có mã hóa đơn, số tiền, định danh sản phẩm hay dữ liệu phiên. Trước khi phát, dịch vụ kiểm tra lại từng phiên, bao gồm thời hạn token và thời hạn tự khóa. Kiểm tra này không tính là hoạt động của người dùng. Khi token được thay thế, tab dừng kết nối cũ và mở kết nối mới.

## Tính nhất quán

Máy chủ đưa cờ vào hàng đợi trong bộ nhớ có sức chứa 256 thông báo. Nếu hàng đợi đầy hoặc gửi thất bại, ghi cảnh báo và giữ nguyên kết quả ghi chứng từ. Không cam kết phát lại. Thiết kế áp dụng cho một tiến trình API phục vụ một cửa hàng.

Máy nhận gộp cờ trong 80 ms, hủy lượt đọc cũ và tải lại các truy vấn đang dùng. Đánh dấu dữ liệu chưa mở là cũ. Khi quay lại tab, có mạng hoặc kết nối thành công thì đối chiếu lại. Tab đang hiển thị còn đối chiếu mỗi 30 giây. Khi mất kết nối, thử lại với thời gian chờ tăng từ 1 đến 30 giây. Máy chủ mới là nơi quyết định thanh toán và trừ kho.

## Phát hành

Không có thay đổi schema sau V008. Triển khai API trước frontend để tránh hiển thị cảnh báo do chưa có hub. Cần kiểm tra lại giới hạn kết nối trước khi mở rộng số quầy hoặc chạy nhiều tiến trình. Không có đồng bộ giỏ, xác nhận tiền tự động hoặc cơ chế ghi ngoại tuyến trong đợt này.
