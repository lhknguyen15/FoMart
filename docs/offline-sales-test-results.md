# Bán tiền mặt ngoại tuyến · Bằng chứng RED

25/12/2026 · [Kế hoạch 172e7f8](offline-sales-test-plan.md) · [Hợp đồng b1c270f](adr/0017-offline-sales.md) · Test 2567109, d95a19b. Nền ứng dụng b81a34a. Không có thay đổi mã chạy hoặc migration trong mốc này.

## Kết quả trước triển khai

| Bộ chạy chọn lọc | Đạt | RED | Kết quả quan sát |
|---|---:|---:|---|
| OfflineSaleTests trên SQL Server 2022 Testcontainers | 2 | 20 | Gửi lại nguyên giỏ trực tuyến đạt. Truy cập không đăng nhập bị chặn. Năm biến thể đổi giỏ cùng UUID nhận 200. GET danh mục trả 404. 14 ca gửi ngoại tuyến gặp 405, kể cả hai yêu cầu đồng thời đều 405. |
| Vitest offline-sales.component | 1 | 2 | Giỏ trực tuyến có thể thanh toán. Sau mất mạng, nút chuyển khoản vẫn bật và thiếu thông báo khi chưa có danh mục trên máy. |
| Playwright Chrome trên host tạm | 5 | 3 | Năm ca đối chứng E2E-01 đạt. Ba ca ngoại tuyến thất bại như mô tả dưới đây. Không có ca bỏ qua trong JUnit. |

### Chi tiết cần sửa

- A02. Gửi lại cùng người và ID sau khi đổi số lượng, đơn giá dòng tay, tên hàng, phương thức hoặc tiền khách đưa đều nhận lại hóa đơn cũ. Mong đợi 409. Chưa thấy ghi trùng hóa đơn trong các ca này.
- E01/E02/E08. Sau khi tạo hàng và nhập hai lô, quầy kết nối thành công nhưng thiếu trạng thái danh mục sẵn sàng. Ca này dừng trước khi thử thu tiền ngoại tuyến và kiểm tra kích thước.
- E02. Một ca độc lập thêm 8 hộp khi có mạng, ngắt mạng bằng Playwright, xác nhận navigator.onLine bằng false. Giỏ vẫn đủ 8 hộp nhưng nút chuyển khoản vẫn cho thao tác.
- E04. Cho POST qua máy chủ, xác nhận HTTP 201 rồi ngắt phản hồi tới quầy. GET theo ID xác nhận đã lưu 80.000đ. Quầy hiện “Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.” Không thấy thông báo chưa rõ kết quả hoặc đã ghi nhận. Chưa có bằng chứng thu tiền hai lần.

### Chạy lại

```powershell
dotnet test backend/FoMart.Tests -c Release --filter FullyQualifiedName~OfflineSaleTests
npm --prefix frontend test -- offline-sales.component
npm --prefix frontend run test:e2e
```

Lần đo RED chạy BrowserTests.RunPlaywright với Chrome, lọc tạm tên `Offline E0|E2E-01 ` rồi gỡ bộ lọc. Lệnh E2E trên chạy đầy đủ. Kết quả trình duyệt đọc từ frontend/test-results/browser.xml, không tính thêm bài xUnit bọc Playwright. TypeScript và ESLint trên tệp thử mới đạt.

## Chưa được kiểm chứng

Phản hồi 404/405 chứng minh thiếu API, chưa chứng minh quy tắc kho, giá, doanh thu qua ngày hoặc rollback sai. Ca không đăng nhập đạt nhờ chặn từ ngoài, cần chạy lại sau khi có route. Chưa đo ranh giới thời gian chính xác, camera và tốc độ, chưa kiểm hết quyền thu hồi, tranh chấp nhiều tab, hết dung lượng, thử lại, đổi ca, ngắt khi đang ghi, PWA hay thiết bị thật. Cần bổ sung ca tự động cho các phần lưu trữ và đồng bộ trước khi triển khai chúng. Chưa chạy hồi quy toàn dự án tại mốc RED.
