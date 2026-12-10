# ADR-0007: Tỷ lệ ghi nhận theo giá bán hiện hành và ngày duyệt kiểm kê

Ngày 09/12/2026. Accepted: người dùng “Duyệt” bộ RR-D1…D5, expected và wireframe tại `e5c24d7`, PR #34. UC-10/SC-14, spec 6.5; liên quan UC-05/06/09, ADR-0005/0006.

R lấy tổng mỗi hóa đơn paid một lần theo paid_at, gồm hàng chưa khai báo; không định giá lại hóa đơn. U lấy −diff âm của dòng kiểm kê approved, reason unrecorded_sale, nhân sale_price đơn vị cơ sở hiện hành. Không cộng moves âm vì có thể có cân bằng lô tổng 0. Các nguyên nhân khác, kể cả undelivered_sale dương, không điều chỉnh R/U. Không tạo hóa đơn ước tính hoặc thay đổi tồn.

Kỳ ngày Việt Nam bao gồm hai đầu, tối đa 366 ngày đến hôm nay. U được ghi vào ngày approved_at; không biết ngày bán thực tế hoặc người bán của sai lệch. Một cutoff T từ TimeProvider loại timestamp tương lai; một statement RCSI đọc nhất quán trạng thái/giá/R/U/ngày. T không có nghĩa truy vấn database lịch sử as-of.

Giá hiện hành đúng spec; đổi giá có thể đổi U/tỷ lệ kỳ cũ. Không thêm snapshot giá/migration. Sản phẩm hoặc đơn vị inactive vẫn tính. Thiếu base unit giữ dòng và phần biết, full U/mẫu số/tỷ lệ NULL; giá 0 là biết. R+U=0 thì complete nhưng tỷ lệ NULL/no_revenue. 100% không chứng minh mọi lượt bán đã được ghi đủ.

SQL dùng DECIMAL(38,0), xuất chuỗi; ứng dụng dùng BigInteger, UI dùng BigInt. Tỷ lệ nguyên basis points, half-up một lần từ tổng R/(R+U), không trung bình tỷ lệ ngày. V1 chỉ tổng và ngày, đủ mọi ngày, API không phân trang; UI 31 ngày/trang, URL giữ from/to/page. Chỉ owner. Hủy hóa đơn loại R khỏi ngày nhận gốc theo báo cáo Revenue hiện có; không ghi doanh thu âm ở ngày hủy.

Hệ quả: ước tính không phải tiền đã thu hoặc dữ liệu bán bị truy nguyên chính xác. UI luôn giải thích hai mốc ngày và giá hiện hành, báo thiếu giá/không có doanh thu bằng chữ. Nếu cần cố định giá lúc duyệt hoặc thêm chiều nhân viên/vị trí/sản phẩm, phải duyệt yêu cầu và oracle mới trước khi triển khai. Không thay đổi contract các module cũ.
