# ADR-0009 · Xác nhận phiếu đặt hàng khi có thể mất phản hồi

12/12/2026 · UC-03 bước 3–5, SC-09, BR-02/03/09/10/12, NFR-08/10. Căn cứ [kế hoạch 63c19d5](../purchase-orders-test-plan.md), PR #38 đã merge. Đã triển khai V006 và kiểm chứng trên SQL Server thử nghiệm.

## Bối cảnh

Chủ tiệm có thể chủ động đặt thêm đúng mặt hàng vừa đặt. Cũng có trường hợp máy chủ đã lưu nhưng điện thoại chưa nhận được phản hồi. Chỉ so danh sách hàng và thời điểm sẽ không phân biệt được hai ý định. Khóa nút trên giao diện không bảo vệ được trường hợp nhiều yêu cầu tới máy chủ.

## Quyết định

1. Nháp chỉ tồn tại trên giao diện. Chủ tiệm chọn một nhà cung cấp đang hoạt động, 1–100 sản phẩm khác nhau, mỗi sản phẩm một đơn vị đặt. Hiện cảnh báo phiếu chưa nhận và thay đổi nhà cung cấp mặc định. Không tự điều chỉnh số lượng người dùng đã sửa. Đổi quy cách phải nhập lại lượng. Lượng đặt và lượng quy đổi đều là số nguyên dương vừa Int32.
2. Sinh requestId mới cho mỗi lần xác nhận có chủ ý. Trong một giao dịch, kiểm tra nhà cung cấp, sản phẩm, đơn vị, hệ số và lưu đầu phiếu, dòng cùng dữ liệu chốt. Khóa duy nhất trong DB bảo vệ trước yêu cầu đồng thời. Khi tranh chấp cùng khóa, rollback giao dịch thua và đọc lại phiếu đã lưu. Không biến lỗi unique khác thành thành công.
3. Kiểm tra quyền và tìm yêu cầu cũ trước khi kiểm tra lại danh mục. Với cùng người lập, NCC, ghi chú đã trim (rỗng thành null) và dãy productId, unitId, factor, qty theo đúng thứ tự, trả chi tiết phiếu đã có với trạng thái nhận hiện tại. Trả 201 khi tạo, 200 khi thử lại đúng yêu cầu và 409 khi dùng lại khóa sai nội dung hoặc người lập. Tra cứu theo requestId của người khác trả 404.
4. Khi chưa biết kết quả, giữ khóa cùng nội dung đã gửi trong sessionStorage theo tài khoản. Tải lại cùng tab chỉ tra cứu. Không tự POST khi mở lại. Thử lại phải giữ cả khóa và payload. Cảnh báo khi không lưu tạm được. Xóa dữ liệu sau khi biết kết quả chắc chắn hoặc khi đăng xuất, đổi tài khoản. Không lưu thêm token.
5. Chốt tên NCC, thứ tự dòng, tên hàng, tên đơn vị đặt và cơ sở, hệ số khi xác nhận. Tin nhắn dùng số lượng đặt gốc, không kèm ghi chú, giá hay thông tin liên hệ. Chỉ chép văn bản theo thao tác người dùng, có cách chép thủ công. Không gửi tin. Phiếu hủy hoặc thiếu dữ liệu chốt không có nội dung để sao chép.

## Hệ quả

V006 thêm hai bảng dữ liệu chốt theo phiếu và dòng, ràng buộc chống ghép chéo, khóa requestId duy nhất và quyền chỉ đọc/thêm cho ứng dụng trên hai bảng. Đồng bộ trigger khóa hệ số với kiểm tra hiện có trong Catalog. Không sửa V001–V005 hoặc tự dựng lại lịch sử. Đã kiểm tra nâng cấp từ V005 có dữ liệu, chạy lại migrator và thử quyền ứng dụng trên máy chủ tạm. Xem [kết quả kiểm thử](../purchase-orders-test-results.md).

Phiếu ở trạng thái ordered, received_qty ban đầu bằng 0. Không tạo phiếu nhập, giữ chỗ, thay đổi tồn hoặc danh mục. Lập phiếu không đồng nghĩa giao hàng. Nhận theo phiếu thuộc UC-04.
