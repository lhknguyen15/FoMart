# UC-07 · Kết quả kiểm thử chuyển kho

21/12/2026 · [Kế hoạch](stock-transfers-test-plan.md) đã duyệt tại f8f4db8 trên develop c3b9a8e. [ADR 0014](adr/0014-stock-transfers.md) ghi quyết định D1–D7. Chỉ dùng SQL Server tạm. Chưa áp dụng V008 lên dữ liệu kinh doanh.

## Trước và sau triển khai

- RED tại 5e7ea06 trước khi thêm API và trang. 7 ca xUnit chưa đạt do thiếu endpoint và chưa tự bù, kho còn 12 thay vì 7. 3 ca component thiếu trang. 6 ca Playwright mới thất bại, 30 ca cũ đạt.
- GREEN tại 093aeb4 gồm 11/11 ca StockTransferTests với Kestrel và SQL, trong đó 4 ca bổ sung kiểm chứng nhiều kho, thiếu hàng, hạn dùng và lỗi ghi. Vitest đạt 222/222, build và lint đạt trước lần chỉnh cuối về cuộn menu.
- Playwright phát hiện dữ liệu giả lập Lãi gộp thiếu vị trí và liên kết Nhân viên bị đẩy khỏi vùng nhìn khi menu tải xong. Sau khi sửa, đạt 36/36 trên Chrome gồm 16 Lãi gộp, 5 phiên, 9 Nhân viên và 6 Chuyển kho.

- Chạy lại tại c034937 đạt 37/37, gồm 7 ca chuyển kho. E03 và E05 dùng mã vạch nhập bằng Enter và tìm tay. Máy chủ từ chối dòng thiếu, kho vẫn còn 4 chai. Tạo hóa đơn chờ qua API vẫn còn 4, xác nhận qua API còn 1. Lịch sử UI hiển thị 3 chai và liên kết đúng hóa đơn.

## Đối chiếu theo nhóm

| Ca | Bằng chứng đã kiểm tra |
|---|---|
| A01–A06 | Khách bị từ chối, chủ và nhân viên lập phiếu, chặn cặp và khóa sai, gợi ý 9 rồi 2, quy đổi lốc và hộp, FEFO/FIFO, không trả unitCost. |
| A07–A10 | Thiếu một dòng và lỗi SQL không ghi dở. Khóa trùng cùng người trả phiếu cũ, khác người hoặc nội dung trả 409. Hai yêu cầu đồng thời. Đối chiếu SQL hai cặp biến động 4 và 3, đúng giá vốn, tổng giá trị 104.000đ. |
| A11–A14 | Thanh toán tiền mặt và chuyển khoản, xác nhận lặp, gộp nhu cầu, chọn lô qua hai kho, không lấy kệ khác, thiếu sau bù, từ chối lô hết hạn, hoàn tác và hủy bán. |
| U01, U02, U04 | Vitest kiểm tra một vị trí, sửa lượng, quay lại, giữ lượng khi 409 và gửi lại đúng payload khi chưa rõ kết quả. |
| E02, E04 | Nhân viên chuyển 7 từ gợi ý 9. Cắt phản hồi sau HTTP 201, gửi lại, kiểm mã CK, tải lại, gợi ý 2, kệ 10 và kho 5. Tranh tồn kiểm ở API. |
| U06, E06 | 320, 390, 768, 1024 và 1440 px. Tìm GP A, kiểm đơn vị, nút ít nhất 48 px, Enter mở, Escape đóng, không tràn ngang. |
| DevTools | Kiểm tra tại 320 px, hướng Kho sau → Kệ bán, tìm kiếm và quay lại từ hộp xác nhận. GET gợi ý và tìm sản phẩm trả 200, không thấy lỗi console khi kiểm tra. |

## Chưa nghiệm thu

Not run cho E01 thêm kho rồi kiểm cả hai vai trên trình duyệt, tranh tồn giữa hai browser context, toàn bộ luồng bán và hủy qua UI, đối chiếu chéo báo cáo và kiểm kê F6, xác nhận chờ đồng thời từ hai máy, đổi ca giữa phiếu, camera, máy quét thật, điện thoại thật, zoom 200%, trình đọc màn hình và duyệt thủ công đủ năm kích thước. Các dòng trên chỉ xác nhận phần đã nêu của từng nhóm.

## Chạy lại

Từ gốc dự án chạy `dotnet test backend/FoMart.Tests --filter FullyQualifiedName~StockTransferTests` với Docker. Trong frontend chạy `npm test -- --maxWorkers=2`, `npm run build`, `npm run lint` và [bộ Playwright dùng API tạm](browser-testing.md). Đọc JUnit tại `frontend/test-results/browser.xml` để đối chiếu từng ca.
