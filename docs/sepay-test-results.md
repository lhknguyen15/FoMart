# Kiểm thử chuyển khoản SePay · 25/12/2026

Đối chiếu [kế hoạch](sepay-test-plan.md) và [ADR 0016](adr/0016-sepay.md). Chạy SQL Server 2022 trong Testcontainers, V009 trên database tạm. Webhook dùng dữ liệu giả và khóa riêng của bộ thử, không kết nối ngân hàng.

## Từ ca thất bại đến bản sửa

| Mốc | Bằng chứng |
|---|---|
| 6384954, f09a860 | API ban đầu thiếu đường dẫn thanh toán và cờ cài đặt. Sau khi sửa phiên đăng nhập giả của Vitest, chạy lại trên mã giao diện cũ, 3 ca thất bại vì thiếu giao diện. Bổ sung rollback và tranh chấp với xác nhận tay. |
| cb747bd, 11e3108 | Kiểm thử tích hợp với cài đặt và SignalR đạt 27/27. Chrome chạy bộ chính đạt 55/55, JUnit tại `frontend/test-results/browser.xml`. |
| 91cd63a → 1c8a400 | Tái hiện việc dùng lại xác nhận lô hết hạn khi tạo QR. Sau sửa, 14/14 ca đạt. Khoản đã nhận phải chờ kiểm tra mới nếu cần bán hàng hết hạn. |
| 2e80f91 → eccade9 | Hai ca API và một ca hook thất bại trước sửa. Giữ khoản thiếu qua 100 lần chốt tiếp theo, trả ID đối soát dạng chuỗi cho trình duyệt, không báo nhận lại chỉ vì rowversion đổi. Sau sửa đạt 16/16 API và 4/4 Vitest SePay. Build và lint frontend đạt. |

## Cách chạy lại

Từ thư mục gốc khi Docker đã sẵn sàng và frontend đã cài phụ thuộc cùng trình duyệt Playwright.

```powershell
dotnet test backend/FoMart.Tests -c Release --filter FullyQualifiedName~PaymentTests
npm --prefix frontend test -- sepay
npm --prefix frontend run test:e2e
```

API kiểm tra chữ ký, thời gian, tài khoản, quyền, mã mơ hồ, trùng giao dịch, tranh chấp, gán và hoàn tác. Ca bán 8 đơn vị từ 3 trên kệ và 12 trong kho kiểm tra tồn còn 0 và 7, tổng hóa đơn 80.000đ và sổ kho không lệch. Khoản thiếu giữ nguyên tồn.

Playwright bật tích hợp qua UI, tạo hóa đơn qua API, gửi webhook ký cục bộ, kiểm tra thông báo trong 3 giây, khoản thiếu 15.000đ và thao tác gán của chủ. Kiểm tra chiều rộng trang đối soát tại 320, 390, 768, 1024 và 1440 px. Kết quả hồi quy từng phiên bản nằm trong GitHub Actions của PR #55.

## Phạm vi chưa nghiệm thu

Chưa chạy trọn kịch bản SePay ba quầy đồng thời, ngắt mạng và nối lại, kiểm tra trực quan ở zoom 200%, toàn bộ bàn phím, trình đọc màn hình, âm thanh và điện thoại thật. Chưa xác nhận HTTPS từ nhà cung cấp hoặc giao dịch thật. Chưa áp dụng V009 vào database cửa hàng.
