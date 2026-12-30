# FoMart · Rà soát giai đoạn 6 ngày 26/12/2026

Đối chiếu [đặc tả](spec.md) với các màn hình, API và [kết quả nghiệm thu](phase-6-acceptance.md) trên nhánh kế thừa PR #70. Bảng này ghi phạm vi đã có trong mã nguồn. Các bước trong cột cuối vẫn cần xác minh trước khi triển khai tại tiệm.

| UC | Chức năng đã có | Việc còn lại |
| --- | --- | --- |
| 01 | Danh mục, đơn vị, tạo nhanh, duyệt giá, nút bán nhanh | Quét trùng từ hai thiết bị, thay hệ số sau giao dịch và đối chiếu bảng giá |
| 02 | Nhà cung cấp, nhóm hàng, vị trí, kệ mặc định | Thử ngừng vị trí có nhiều lô bù trừ khi đang có quầy bán |
| 03 | Gợi ý theo tồn, lập đơn theo nhà cung cấp, sao chép tin | Chạy lại luồng trình duyệt riêng theo [hướng dẫn](browser-testing.md), kiểm tra nội dung sao chép trên điện thoại |
| 04 | Nhập trực tiếp hoặc theo đơn, nhận nhiều lần, xác nhận thừa, hủy phiếu | Hai người nhận cùng đơn, giá nhập bị ẩn và tạo nhanh sản phẩm qua máy quét thật |
| 05 | Giỏ, tiền mặt, VietQR, SePay, đồng bộ và duyệt đơn ngoại tuyến | Đo từ khi nhận mã đến khi giỏ hiển thị, thử mất điện và webhook thật |
| 06 | Bỏ hóa đơn chờ, hủy hóa đơn đã trả và đảo tồn theo lô | Thử hai phiên đồng thời khi có tiền vào, kể cả quầy chưa cập nhật ứng dụng |
| 07 | Gợi ý chuyển, chọn đơn vị, chuyển thủ công và tự bù từ kho | Máy quét thật khi mạng chậm và hai người tranh cùng tồn nguồn |
| 08 | Hạn dùng, chọn lô qua nhiều trang, lập và duyệt phiếu hủy | Nhiều dòng cùng lô và lô thay đổi trước khi duyệt |
| 09 | Đếm mù nhiều đơn vị, xử lý chênh lệch và cân bằng lô | Chạy thử tồn đầu kỳ, kiểm kê cùng lúc bán và đối chiếu giá vốn |
| 10 | Báo cáo chủ tiệm, thẻ kho và xuất Excel | Còn thiếu báo cáo doanh thu ca riêng cho nhân viên. Cần xác định mốc mở, đóng ca và cách tính đơn nhận tiền sau đổi ca. Giữ giới hạn báo cáo toàn tiệm cho chủ tiệm |
| 11 | Nhân viên, PIN, khóa phiên, cấu hình cửa hàng và tự khóa | Xác minh thu hồi quyền trên nhiều máy, phiên ngoại tuyến và tự khóa khi đang sửa dữ liệu |

## Thử tải API bán hàng

Chạy từ thư mục gốc với Docker, .NET SDK và các gói đã khôi phục. Kiểm thử chỉ chạy khi bật biến môi trường dưới đây. Bộ thử dựng API riêng trên loopback và SQL Server 2022 bằng Testcontainers, áp dụng migration và seed vào database tạm.

```powershell
$env:FOMART_LOAD_TEST = '1'
try {
    dotnet test backend/FoMart.Tests --filter FullyQualifiedName~MultiTillLoadTests --logger "console;verbosity=detailed"
} finally {
    Remove-Item Env:FOMART_LOAD_TEST
}
```

Thêm 5.000 sản phẩm vào dữ liệu mẫu, mỗi sản phẩm có một đơn vị cơ sở. Nhập 1.100 chai của cùng một sản phẩm vào kệ. Một chủ và bốn nhân viên đăng nhập độc lập. Mỗi người tải danh mục, tra mã 200 lần, tìm tên 20 lần và lập 200 hóa đơn, mỗi hóa đơn một chai giá 10.000đ. Trong số đó 20 hóa đơn cuối của mỗi người đi qua API ngoại tuyến và được gửi lại một lần với cùng mã.

Kết quả bắt buộc gồm 1.000 hóa đơn đã thanh toán của 5 người, tổng cộng 10.000.000đ, còn 100 chai ở kệ và không có sai lệch sổ kho. Mỗi lần gửi lại phải trả về mã hóa đơn cũ. Bài thử thất bại nếu có lỗi HTTP ngoài dự kiến.

Thời gian được đo trên máy phát triển từ lúc gửi HTTP đến khi đọc xong phản hồi. Thời gian toàn bài gồm các lượt gửi lại, không tính khởi động và chuẩn bị dữ liệu. Mẫu tra mã tập trung vào một sản phẩm để tạo tranh chấp. Cần đo riêng thời gian hiển thị giỏ, thao tác người bán và độ trễ mạng tại tiệm theo NFR-04.

### Kết quả ngày 26/12/2026

Lần đầu chạy trong 46,16 giây với .NET 10 bản Debug và SQL Server 2022 trên Docker Desktop. Số hóa đơn, số người bán, doanh thu, tồn kệ, đối chiếu sổ kho và mã hóa đơn gửi lại đều khớp. P95 là thời gian mà 95% yêu cầu hoàn tất trong khoảng đó hoặc nhanh hơn.

| API | Số yêu cầu | Trung vị (ms) | P95 (ms) | Lớn nhất (ms) |
| --- | ---: | ---: | ---: | ---: |
| Tải danh mục ngoại tuyến | 5 | 257,2 | 257,9 | 257,9 |
| Tra mã vạch | 1.000 | 9,7 | 15,2 | 63,7 |
| Tìm sản phẩm theo tên | 100 | 37,8 | 130,0 | 344,1 |
| Bán tiền mặt trực tuyến | 900 | 182,7 | 434,8 | 831,1 |
| Ghi hóa đơn ngoại tuyến lần đầu | 100 | 126,0 | 172,8 | 211,9 |

Mẫu danh mục chỉ có năm lượt tải. Không dùng kết quả này để dự báo tốc độ mạng tại cửa hàng. Gửi lại 100 hóa đơn là bước đối chiếu riêng, không cộng vào mẫu ghi lần đầu.

Lần chạy thứ hai trên database tạm mới hoàn tất trong 32,54 giây. Các đối chiếu ban đầu đều đạt. Truy vấn SQL bổ sung xác nhận đúng 100 hóa đơn ngoại tuyến và 1.000 dòng xuất bán gắn với 1.000 dòng hóa đơn khác nhau, tổng biến động −1.000 chai. P95 lần này là 12,0 ms cho tra mã, 123,3 ms cho tìm tên, 175,9 ms cho bán trực tuyến, 139,6 ms cho ghi đơn ngoại tuyến và 318,1 ms cho tải danh mục.

### Ưu tiên trước khi chạy thử tại tiệm

1. Chốt phạm vi ca bán với chủ tiệm trước khi cấp quyền xem doanh thu cá nhân. Đăng nhập lại, đổi PIN hay tự khóa đều có thể diễn ra giữa ca.
2. Kiểm tra chống ghi trùng khi mất mạng sau lúc máy chủ đã lưu, nhiều tab và đổi nhân viên. Thử bằng dữ liệu giả trên thiết bị tại tiệm.
3. Xác minh sao lưu hằng ngày và phục hồi vào cơ sở dữ liệu riêng, kết nối SePay và quy trình đối soát. Chưa thay đổi lịch sao lưu hoặc dữ liệu FoMart trong đợt rà soát này.
