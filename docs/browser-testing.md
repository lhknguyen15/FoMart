# Kiểm thử trình duyệt FoMart

## Chạy tại máy phát triển

Cần Docker chạy Linux containers, .NET SDK 10 và Node theo `frontend/package.json`. CI dùng Node 24. Từ thư mục gốc, khi cài mới, chạy các lệnh sau.

```powershell
Set-Location frontend
npm ci --legacy-peer-deps
npx playwright install chromium
npm run test:e2e
```

Nếu đã có Chrome, có thể đặt `$env:FOMART_BROWSER_CHANNEL = 'chrome'` trong PowerShell thay cho bước cài Chromium. Chỉ cần chạy lại `npm run test:e2e` khi đã có đủ phụ thuộc. Không cần mở cửa sổ Chrome, chạy API hoặc Vite thủ công.

## Đo thời gian bán hàng NFR-04

Chạy riêng từ gốc repo sau khi cài phụ thuộc. Cần cổng 5187 trống. Lệnh dùng bản build Vite mới nhất, API loopback và SQL Server riêng do Testcontainers tạo. Không chạy đồng thời với bộ Playwright khác vì dùng chung cổng và thư mục kết quả.

```powershell
npm.cmd --prefix frontend run build
if ($LASTEXITCODE -ne 0) { throw 'Không tạo được bản build' }
$env:FOMART_LOAD_TEST = '1'
try {
    dotnet test backend/FoMart.Tests --filter FullyQualifiedName~MeasureTillBrowser
    if ($LASTEXITCODE -ne 0) { throw 'Bài đo thất bại' }
    Select-String -Path frontend/test-results/browser.xml -Pattern 'TILL_TIMING'
} finally {
    Remove-Item Env:FOMART_LOAD_TEST
}
```

Playwright mô phỏng đầu đọc bàn phím trên Chrome hoặc Chromium. Mỗi chiều rộng 360 và 1280 px dùng 20 sản phẩm khác nhau trong danh mục có thêm 5.000 sản phẩm. Quầy đã kết nối, mỗi giao dịch gồm 1 hoặc 3 món xen kẽ và một lần bấm **Xong · Tiền mặt**. Kiểm tra phản hồi tạo mới, tổng tiền, trạng thái đã thu, mã hóa đơn khác nhau, giỏ trống và sổ kho sau cả hai lượt.

- `scanMs` đo từ sự kiện nhận mã đến khung hình sau khi dòng có tên sản phẩm xuất hiện trong bố cục giỏ. Dòng có thể nằm ngoài vùng nhìn thấy khi phải cuộn. Không bao gồm thời gian nhận diện mã của camera.
- `cashMs` đo từ trước khi gõ mã đầu tiên đến khi Playwright thấy kết quả bán và giỏ trống, gồm cả độ trễ công cụ. Không mô phỏng thời gian người bán cầm sản phẩm, nhận tiền hoặc trả tiền thừa.
- `overTarget` đếm mẫu từ 300 ms hoặc 5.000 ms trở lên. Đánh giá các mẫu này riêng. Bài kiểm tra tự động xác minh tính đúng của giao dịch, không dùng tốc độ máy phát triển làm điều kiện chặn CI.

## Phạm vi

| Nhóm | Bằng chứng |
|---|---|
| NFR-09 | `idle-lock.e2e.spec.ts` trong bộ chính. Chờ thật một phút để kiểm hạn phía API, chạy thêm tình huống với đồng hồ trình duyệt cho cảnh báo ở năm chiều rộng. Không thu trace, ảnh hoặc video của ca này. |
| E2E-01 | Tại 320, 390, 768, 1024 và 1440 px, mở Tổng quan khi chưa đăng nhập, kiểm tra chuyển trang và độ rộng trang đăng nhập, xác minh đúng cửa hàng tạm, gửi form bằng Enter, nhận HTTP 200, quay lại Tổng quan và tải lại thành công. |
| Lãi gộp với API mô phỏng | 15 ca Playwright gồm phân quyền, ngày, trạng thái lỗi, phân trang, bàn phím và kích thước màn hình. |
| Lãi gộp F1 với SQL và API thật | Kiểm tra lãi đã biết 8.000đ, trạng thái thiếu vốn, nhóm Đồ uống, doanh thu 61.000đ và làm mới. |
| UC-11 E01–E05 | 9 ca với API và SQL thật. Tạo và đổi ca, khóa hai thiết bị, đặt lại PIN, chống ghi đè giữa hai máy, kiểm tra bàn phím ở năm chiều rộng. Dùng số điện thoại riêng theo ca và xác minh mã cửa hàng trước khi ghi. |
| UC-07 | E02 và một phần E03–E06. Chuyển kho, gửi lại sau mất phản hồi, thiếu một dòng, truy phiếu bù sau thanh toán qua API và năm chiều rộng. Xem [kết quả và giới hạn](stock-transfers-test-results.md). |
| SignalR | Hai phiên độc lập kiểm tra hóa đơn chờ và tồn sau thanh toán, hủy bán. Gián đoạn kết nối, làm mới thủ công và kết nối lại. Xem [kết quả và giới hạn](realtime-sync-test-results.md). |

`npm run test:browser` chạy riêng các ca mô phỏng và bỏ qua F1 thật khi thiếu API. Hai tệp đặt hàng và nhận hàng vẫn cần `ServePurchaseOrders`, `FOMART_PO_REVIEW=1` và `FOMART_TEST_API_URL` trùng host tạm. Chúng nằm ngoài số ca của job browser. Không dùng kết quả trên để kết luận đã nghiệm thu toàn bộ UC-03, UC-04, zoom 200%, trình đọc màn hình hoặc camera.

## Cách ly và bằng chứng

- `BrowserTests` dùng lại `GrossProfitFixture` để tạo SQL Server Testcontainers, chạy migration và seed trên database tạm, mở API loopback cổng ngẫu nhiên và dọn sau khi chạy. Vite chỉ nghe trên 127.0.0.1 cổng 5187 và từ chối dùng chung máy chủ đang chạy. Giữ cổng này trống. Không truyền chuỗi kết nối hay token cá nhân.
- Các ca trong lượt chạy dùng chung dữ liệu F1 và có browser context riêng. Với module ghi dữ liệu, bổ sung fixture tách biệt hoặc khôi phục trạng thái trước từng ca. Xác minh mã cửa hàng tạm trước khi đăng nhập hoặc ghi dữ liệu. Không dựa vào thứ tự test.
- Đọc số ca từ JUnit. Bộ chính ghi `frontend/test-results/browser.xml` và `frontend/playwright-report/index.html`. Bộ Cửa hàng chạy riêng 10 ca E01–E06 trên SQL tạm khác, ghi `frontend/settings-results/browser.xml` và `frontend/settings-report/index.html`. Tắt ảnh, video và trace cho bộ Cửa hàng. Job browser tải báo cáo lên GitHub Actions trong 7 ngày. Không commit artifact.
- Chạy mô phỏng riêng để giữ trace, video và ảnh khi lỗi. Lượt tích hợp tắt trace và video để tránh ghi token. Ca đăng nhập cũng tắt ảnh tự động. Chỉ chia sẻ bằng chứng đã kiểm tra và loại thông tin nhạy cảm.
- Khi cần điều tra tương tác, dùng Chrome DevTools MCP với trang FoMart cô lập và kiểm tra đúng mã cửa hàng. Đối chiếu phản hồi API, lỗi console và phần tử đang hiển thị. Đánh giá trực quan qua Computer Use và lưu kết quả theo test plan. CI chạy độc lập với hai công cụ này.
