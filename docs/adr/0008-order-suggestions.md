# ADR-0008 · Tính gợi ý đặt hàng từ số bán và tồn toàn tiệm

Ngày 12/12/2026 · UC-03 bước 1–2, SC-09, BR-17 · Theo [OS-D1…D5](../order-suggestions-test-plan.md) tại `8438dcf`, PR #36.

## Bối cảnh

Chủ tiệm muốn rà hàng dưới mức tối thiểu và biết nên mua bao nhiêu. Ngưỡng cảnh báo và nhu cầu dự trữ là hai đại lượng riêng. Một mặt hàng bán chậm vẫn có thể đủ dùng dù đã xuống dưới ngưỡng.

## Quyết định

- Chỉ chủ tiệm được xem. Chọn sản phẩm active có min_stock dương và tồn S dưới ngưỡng. Cộng có dấu mọi lô và vị trí, kể cả vị trí đã ngừng dùng. Không có dòng tồn thì S bằng 0.
- Chốt T một lần. B là tổng base_qty theo sản phẩm của dòng hóa đơn đang paid từ 0 giờ Việt Nam của ngày thứ 13 trước hôm nay đến T, gồm hai đầu. Kỳ có 14 ngày kể cả hôm nay. Giữ hàng giá 0 và đơn vị bán cũ. Không suy lượng bán từ kiểm kê hoặc biến động kho.
- C là số ngày dự trữ cấu hình ở cửa hàng. F là số đơn vị cơ sở trong một đơn vị nhập. Tính N = B × C − 14 × S bằng số nguyên đủ rộng. Chỉ khi N dương mới đề xuất làm tròn lên N / (14 × F). Nếu N không dương, giữ dòng và ghi “Chưa cần đặt”. Tồn âm cần kiểm kê và vẫn được tính vào lượng thiếu. Phiếu chưa nhận chưa trừ vào gợi ý.
- Hiển thị B/14 và max(S,0) × 14/B với hai chữ số thập phân, làm tròn nửa lên. B bằng 0 thì chưa xác định số ngày còn bán. Các số đã làm tròn chỉ dùng để hiển thị.
- Thiếu đơn vị cơ sở hoạt động thì báo lỗi đơn vị và ẩn lượng. Nếu có cơ sở hoạt động, dùng quy cách nhập mặc định đang hoạt động hoặc quay về cơ sở và ghi lý do. Thiếu NCC hợp lệ thì giữ dòng ở nhóm “Cần chọn nhà cung cấp”.
- Tổng, cấu hình và trang 25 sản phẩm phải nhất quán trong mỗi lần đọc. Cộng tồn và bán riêng trước khi ghép. Trả số lượng tổng hợp dạng chuỗi để tránh mất chữ số trên trình duyệt.

## Hệ quả

Gợi ý có thể thay đổi khi nhận hàng, bán, hủy hóa đơn hoặc thay cấu hình. Giao diện ghi thời điểm dữ liệu và nhắc kiểm tra phiếu chưa nhận. Việc xem gợi ý không tạo phiếu và không thay đổi tồn. Tạo phiếu, gửi nội dung cho NCC và đối chiếu nhận hàng thuộc các bước sau.
