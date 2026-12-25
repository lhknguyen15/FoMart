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

## Nghiệm thu bổ sung trên trình duyệt

Commit ff943b5 đạt 8/8 ca chọn lọc bằng Playwright trên SQL Server tạm. Hai ca SePay dùng webhook ký cục bộ. Cùng một nội dung và chữ ký được gửi lại để kiểm tra xử lý trùng.

| Ca | Bằng chứng |
|---|---|
| E02 | Nhân viên A giữ giỏ 2 hộp và tiêu điểm ô tìm kiếm. B lập hóa đơn 8 hộp qua giao diện. Chủ C theo dõi tồn. Trong cửa sổ 3 giây sau phản hồi webhook, A thấy thông báo 80.000đ và mất dòng chờ, B thấy đã bán, C thấy 7 hộp. Giỏ và tiêu điểm của A được giữ nguyên. |
| E02, D6 | Sau khi gửi lại, lô K xuất 3 ở kệ, lô W chuyển 5 từ kho sang kệ rồi xuất 5. Đúng 4 dòng ngoài nhập hàng, tồn kệ 0, kho 7. |
| E04 | Gán khoản chưa khớp rồi gửi lại, danh sách của chủ có đúng một dòng cho ID đó, đúng mã hóa đơn, nguồn assignment, không có cờ xung đột. Nhân viên mở trực tiếp trang bị chặn và không gọi API danh sách. |
| E05 | A mất mạng khi có hóa đơn chờ thứ hai. B nhận thông báo trong 3 giây. Khi A nối lại, GET cập nhật trả đúng khoản đã khớp, dòng chờ biến mất, giỏ còn 2. Tải lại không hiện lại thông báo cũ. |
| E06 | Chromium đặt zoom thật 200% với cửa sổ 1440 × 1000. Enter mở hộp thoại, Tab tới mã hóa đơn, Escape trả tiêu điểm về nút mở. Hộp thoại không tràn ngang. Sau khi đặt lại zoom, kiểm tra trang ở 320, 390, 768, 1024 và 1440 px. |

Đã xem 6 ảnh. Ở 320 px, trạng thái “Cần xem xét hoàn” xuống dòng, vẫn đọc được trọn số tiền và mã. Ở 200%, hai ô nhập và cả hai nút cùng nằm trong khung hiển thị. Trên desktop, thanh điều hướng chung cần cuộn để tới các mục cuối. Ảnh kiểm thử cục bộ nằm trong `frontend/test-results/sepay.*/sepay-*.png` đến lần chạy tiếp theo. CI không lưu ảnh giao dịch.

### Hồi quy khi mở lại hộp thoại

Trong [lần chạy trên PR](https://github.com/lhknguyen15/FoMart/actions/runs/51730549363), E04 hết thời gian khi mở lại ngay sau Escape. Ảnh trạng thái cho thấy hộp thoại trống. Commit 37d4a6e tái hiện bằng cách chuyển sang giao dịch khác rồi phát sự kiện đóng của lần trước. Sau sửa, 5/5 ca Vitest SePay đạt. Hộp thoại mới giữ đúng ID và hai ô nhập trống. Playwright kiểm tra lại ô mã có thể nhập trước khi gán. Giữ nguyên thời hạn kiểm thử.

## Phạm vi chưa nghiệm thu

Chưa kiểm tra toàn bộ kịch bản đổi người dùng khi có khoản chờ, mất riêng kênh SignalR đủ 30 giây với SePay, trình đọc màn hình, âm thanh và điện thoại thật. Chưa xác nhận HTTPS từ nhà cung cấp hoặc giao dịch thật. Chưa áp dụng V009 vào database cửa hàng.
