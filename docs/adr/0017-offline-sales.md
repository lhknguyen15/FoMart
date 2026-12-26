# ADR 0017 · Thu tiền mặt khi quầy mất mạng

25/12/2026 · Chốt phạm vi [D1–D7 tại 172e7f8](../offline-sales-test-plan.md). Nhánh phát triển dựa trên b81a34a. PR SePay #55 chưa merge, cần chạy lại hồi quy sau khi tích hợp. Dành số 0016 cho SePay.

## Giao tiếp

- GET `/api/sales/offline-catalog` cần phiên hợp lệ, trả một bản đầy đủ trong dataResponse gồm locationId, generatedAt UTC và items theo đơn vị đang hoạt động. Mỗi dòng có productId, productName, trackExpiry, unitId, unitName, factor, salePrice và barcode. Không trả giá vốn, lô, tài khoản nhận tiền hoặc bí mật. Với 1.000 mã, dùng một phản hồi nhất quán thay vì tải nhiều trang có thể lệch phiên bản. Kiểm thử tải dở bằng phản hồi bị cắt, không thay bản cũ. Thời hạn 24 giờ tính từ generatedAt.
- POST `/api/sales/offline` nhận id UUID v7, paymentMethod cash, createdAt UTC lúc thu, locationId, cashGiven tùy chọn và lines. Hàng khai báo gửi unitId, qty, expectedPrice, expectedFactor, checkedExpiry cho hàng có hạn. Hàng tay gửi name, qty, unitPrice. Máy chủ lấy người lập từ phiên và kiểm tra dữ liệu. Không dùng checkedExpiry làm confirmExpired. Tách URL để máy chủ cũ không vô tình nhận khoản ngoại tuyến như bán trực tuyến.
- Trả chi tiết hóa đơn kèm isOffline, createdAt, paidAt và syncedAt. Tạo mới 201, lặp nguyên nội dung 200, xung đột 409, sai định dạng 400, phiên không hợp lệ 401. Không gửi lại khoản bị chặn qua API trực tuyến. POST `/api/sales` giữ tương thích client cũ, từ chối 409 khi cùng UUID nhưng khác dữ liệu kinh tế. Mất phản hồi thì GET `/api/sales/{id}` và so khớp người, ID, phương thức, tiền và dòng trước khi kết luận.
- V001 đã có cờ ngoại tuyến, thời điểm và dòng hóa đơn. Dùng dữ liệu chứng từ gốc để đối chiếu, không thay đổi schema trong bước RED. Kiểm tra đồng thời phải bao gồm lúc hai request chưa thấy ID. Không trả lỗi trùng khóa SQL thô.

## Thiết bị

Dexie trong `frontend/src/offline/`. Tách bản danh mục và hàng đợi theo nguồn cửa hàng và ID người dùng. Khóa chính hàng đợi là UUID của giỏ. Lưu bản đã thu bất biến, trạng thái, số lần thử, mốc thử tiếp, lỗi và quyền gửi có thời hạn. Không lưu token, PIN hoặc chi phí trong hai bảng này. Lỗi ghi giữ nguyên giỏ. Khi mở lại, đối chiếu UUID đã lưu trước khi cho phép thu tiếp. Không dùng khóa trình duyệt thay kiểm tra duy nhất trên máy chủ.

Không mở rộng sang đăng nhập ngoại tuyến, khởi động PWA khi mất mạng hoặc chủ duyệt ngoại lệ trong đợt này. Chỉ thử trên máy chủ tạm. Không dùng tại tiệm thật cho tới khi có quy trình xử lý giá đổi và tài khoản bị khóa.
