# UC-04 · Kết quả nhận hàng theo phiếu đặt

13/12/2026 · Nhánh feature/order-receiving từ [kế hoạch 136bf75](order-receiving-test-plan.md) trong [PR #40](https://github.com/lhknguyen15/FoMart/pull/40). Chủ dự án yêu cầu tiếp tục triển khai khi PR kế hoạch còn mở. [ADR-0010](adr/0010-order-receiving.md). Chỉ dùng SQL Server Testcontainers. Không thay đổi database FoMart thật.

## Các mốc

| Phạm vi | Kết quả | Bằng chứng cục bộ trong backend/FoMart.Tests/TestResults |
|---|---|---|
| RED 71439ad trước mã chức năng | 17/17 xUnit và 6/6 Vitest thất bại | receive-red.trx và receive-red.json |
| GREEN bộ ban đầu | 17/17 xUnit và 6/6 Vitest đạt | receive-green.trx và receive-green.json |
| Hồi quy a396d18 và bổ sung 7e6fcd6 | 403/403 backend gồm 20 ca nhận hàng, 205/205 frontend gồm 8 ca nhận hàng | receive-full.trx và receive-full.json |
| Frontend | Build và lint đạt | npm run build, npm run lint |
| Trình duyệt | Kiểm tra một luồng thật trên Chrome. Liệt kê được 6 kịch bản tự động, chưa chạy chúng | Xem phạm vi bên dưới |

Docker chưa khởi động ở lượt đầu. Đã loại lỗi khởi tạo này và chạy lại RED. Các lỗi thật gồm GET open-orders trả 404, POST bỏ qua đơn và chấp nhận chốt thiếu phiên bản, thiếu trường đối chiếu hoặc số lượng cơ sở, chưa có thao tác chọn đơn và xem lại. Lượt hồi quy UI đầu có một ca hết thời gian khi chuyển route. Đã thêm bước chờ router tới /nhap-hang trước khi kiểm nút, giữ nguyên kỳ vọng. Các ca bổ sung sau RED gồm hủy lô đã bán, hủy đồng thời nhận, quyền SQL, lỗi khi đảo, ẩn giá và mất phản hồi.

## Đối chiếu với kế hoạch

- A01–A15 có kiểm tra phát hiện route, quyền, lọc trang, liên kết và tháo đơn, khớp NCC, khớp sản phẩm, thêm/sửa/xóa dòng, giới hạn lượng và 500 dòng, ẩn giá. Không khẳng định đã chạy mọi biến thể như token hết hạn, thay đổi cấu hình và tất cả tổ hợp ngừng dùng.
- A16–A24 kiểm tra hai xác nhận riêng, PN1 và PN2 ở hai vị trí, phần lẻ, tiền, vốn, lô, nhận vượt rồi nhận hàng còn thiếu, nhập trực tiếp và đảo hai chuyến. A25–A30 kiểm tra lô đã bán, chốt hai lần, hai nháp, đổi giá sau khi xem lại, đua hủy và chốt, lỗi SQL giữa giao dịch. Kiểm tổng hợp qua ledger-check.
- A31 kiểm tin nhắn trước và sau vòng đời phiếu. Bộ UC-03 kiểm tên lịch sử và replay riêng. A32 dùng EXECUTE AS với người dùng thuộc fomart_app để thử cập nhật trong giao dịch rollback, đọc tổng và kiểm quyền snapshot. Chưa chạy cả host bằng login giới hạn quyền.
- U01–U03, U05, U07–U11 có kiểm tra thành phần cho các thao tác chọn đơn, quyền vào màn hình, danh sách trống, hàng chưa quét, số lẻ, ẩn giá, thừa, phản hồi thất lạc và xung đột phiên bản. Reviewer độc lập kiểm tra lại qua mã ba sửa đổi về khóa chốt trong lúc tra cứu, giữ đơn khi lật trang, thu gọn đối chiếu và vị trí nút. Phạm vi review đó không bao gồm kiểm thử trình duyệt.

## Chrome và API thật

Host ServePurchaseOrders riêng, kiểm tra mã cửa hàng PO-test qua proxy 127.0.0.1:5196. Dùng API tạo đơn DH00000001 đặt 4 lốc × 6 lon và nháp PN00000002, không dùng dữ liệu tiệm thật. Đăng nhập bằng tài khoản mẫu trên Chrome và xem nháp. Màn hình xem lại hiện 2 lốc giá 62.000 đồng và 3 lon giá 15.000 đồng, tổng 77.000 đồng, thiếu 9 lon. Bấm Hoàn tất, tải lại vẫn hiện Đã nhập kho và Nhận một phần. API trả completed, partial, 15 lon tương ứng 2 lốc nguyên và 3 lon lẻ. Tồn kệ 3, kho sau 15, ledger-check rỗng.

Đây là kiểm tra một phần U14 với dữ liệu rút gọn. Chưa nghiệm thu đủ U04, U06, U12–U16, các thao tác còn lại trên thiết bị thật, năm viewport, zoom 200%, trình đọc màn hình, camera, hai chuyến và đảo qua UI. Không tính số lượt test tự động thành số mục kế hoạch đã nghiệm thu.

## Chạy lại

```powershell
dotnet test backend/FoMart.Tests --filter FullyQualifiedName~OrderReceivingTests
dotnet test backend/FoMart.Tests --filter 'Category!=Manual'
npm.cmd --prefix frontend test -- tests/order-receiving.component.test.tsx
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run test:browser -- --list order-receiving.spec.ts
```

Kịch bản trình duyệt chỉ dành cho host dùng một lần ServePurchaseOrders, có FOMART_PO_REVIEW=1 và FOMART_TEST_API_URL trùng host tạm. Không dùng proxy mặc định hoặc DB đang vận hành.
