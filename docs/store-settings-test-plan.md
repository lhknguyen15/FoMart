# UC-11 · Cấu hình cửa hàng

20/12/2026 · **Chờ duyệt R1–R6, hợp đồng và kết quả kỳ vọng.** Nền `develop` tại `18a6bf2` sau PR #44. Các ca bên dưới chưa chạy.

[Đặc tả UC-11, SC-15, BR-08 và BR-17](spec.md) · [Gợi ý đặt hàng](adr/0008-order-suggestions.md) · [Quy trình test trước](dev-workflow.md) · [Kiểm thử trình duyệt](browser-testing.md)

Chủ tiệm thay đổi thông tin cửa hàng, tài khoản nhận tiền, ngưỡng cảnh báo và quyền xem giá. Mỗi lần lưu phải có kết quả kiểm chứng được ở màn hình sử dụng cấu hình. Không thay đổi chứng từ, giá đã ghi nhận hoặc tồn kho.

## 1. Hiện trạng và quyết định cần duyệt

- V001 đã có một dòng duy nhất trong `core.stores` với id = 1, row_version, updated_by và updated_at. V002 khởi tạo dòng nếu thiếu. Dự kiến không cần migration.
- StoreController chỉ có GET công khai và GET payment cho người đã đăng nhập. StoreService đang suy ra hasBankAccount từ riêng số tài khoản, trong khi payment yêu cầu cả ba trường. useStorePayment giữ dữ liệu tươi 5 phút. Đây là hai rủi ro cần kiểm thử.
- Cờ staff_can_see_cost hiện được đọc trong GoodsReceiptService, StockService và DisposalService. Không được mô tả cờ này như thể chỉ tác động lên phiếu nhập.

| Mã | Đề xuất |
|---|---|
| R1 | Chỉ owner vào `/cai-dat/cua-hang`. Liên kết từ Tổng quan trên điện thoại và menu bên trên desktop. Giữ bốn tab tác vụ và lối vào Nhân viên. Xử lý một cửa hàng, một lần lưu toàn bộ. Chưa làm SePay, tự khóa khi không dùng, chu kỳ kiểm kê hay sắp xếp nút nhanh. |
| R2 | Sửa tên bắt buộc 1–150 ký tự, địa chỉ tùy chọn tối đa 300, điện thoại tùy chọn 8–15 ký tự gồm số ASCII và tối đa một dấu + đầu chuỗi. Bỏ khoảng trắng ngoài trước khi đo. Trường tùy chọn trống lưu NULL. Nhắc chủ tiệm tên, địa chỉ và số điện thoại đang được API công khai trả về. |
| R3 | VietQR là một nhóm gồm BIN 6 chữ số, số tài khoản 1–30 chữ số, tên người nhận 1–100 ký tự sau trim. Giữ số 0 đầu. Đây là giới hạn đầu vào đề xuất cho FoMart. Không xác minh chủ tài khoản với ngân hàng. Hoặc có đủ ba trường, hoặc tắt rõ ràng và xóa cả ba sau xác nhận. Tài khoản cũ thiếu trường phải được sửa hoặc tắt trước khi lưu. |
| R4 | Mặc định giữ hai ngưỡng 7 ngày. Cho nhập số nguyên 1–365 cho mỗi ngưỡng. Giữ kỳ tính bán 14 ngày. Cảnh báo khi còn **dưới** N ngày theo ngày Việt Nam, khác với số ngày dự trữ. Cấu hình cũ ngoài khoảng phải hiện nguyên giá trị và hướng dẫn sửa, không tự cắt số. |
| R5 | Giữ phạm vi quyền hiện có. Bật cho nhân viên xem giá nhập và các trường giá lô, giá trị liên quan đang chịu cờ này ở kho và xuất hủy. Khi tắt, API che các trường đó ngay ở lần đọc tiếp theo. Cả hai trạng thái đều cấm nhân viên xem giá vốn, lãi trên hóa đơn và báo cáo riêng của chủ. Cảnh báo phạm vi trước khi bật. |
| R6 | Chống ghi đè bằng version. Khi thông tin ngân hàng thay đổi, yêu cầu đối chiếu người nhận và xác nhận trước khi gửi. Mỗi lần mở hoặc mở lại màn hình VietQR phải tải mới tài khoản, kể cả hóa đơn chờ đã tạo trước đó. Không hiện QR cũ trong khi tải hoặc khi lỗi. QR đang trưng trên máy khác không tự đổi theo thời gian thực. Cảnh báo chủ tiệm yêu cầu các quầy đóng và mở lại mã, đối chiếu trước khi xác nhận tiền. Không tự đổi trạng thái hóa đơn. |

## 2. Hợp đồng dự kiến

| Đường dẫn | Quyền và kết quả |
|---|---|
| GET /api/stores | Công khai 200. Chỉ name, address, phone, hasBankAccount. Cờ đúng khi cấu hình đủ và hợp lệ theo R3. |
| GET /api/stores/payment | Khách 401. Owner và staff nhận 200 với bankBin, accountNo, accountName khi hợp lệ. Trả 404 nếu chưa có hoặc thiếu thông tin hợp lệ. |
| GET /api/stores/settings | Owner nhận 200 gồm name, address, phone, payment, expiryWarnDays, reorderCoverDays, staffCanSeeCost, version. payment là null nếu tắt, hoặc nhóm ba trường như trên. Dữ liệu cũ thiếu trường trả về cho owner để sửa, kèm cảnh báo giao diện. |
| PUT /api/stores/settings | Owner gửi đủ các trường như GET, version dạng Base64 từ row_version. Gửi payment bằng null để tắt, khác với bỏ trường. Trả 200 cùng dữ liệu đã lưu và version hiện tại. |

Hai API settings trả 401 cho khách, 403 cho staff. Lỗi dữ liệu 400 theo trường. Version thiếu hoặc cũ trả 409, không ghi đè. Không nhận ID, người sửa, thời gian sửa hoặc các thiết lập ngoài phạm vi từ client. Dùng khuôn HTTPResponseData. Thiếu dòng cửa hàng trả lỗi cấu hình 500 như hiện tại, không tự tạo. Không đưa dữ liệu ngân hàng vào URL, log, localStorage hoặc artifact kiểm thử.

## 3. Dữ liệu thử và phép tính độc lập

Dùng SQL Server Testcontainers mới, owner O1 và O2 là hai phiên riêng, nhân viên S, khách G. Cô lập từng ca ghi, không sửa fixture lãi gộp hoặc nhân viên. Nhận diện đúng cửa hàng tạm trước khi ghi. Ca đổi tên dùng database riêng để không phá kiểm tra mã cửa hàng của job browser. Không chuyển tiền, không gọi dịch vụ ngân hàng.

| Bộ | Dữ liệu |
|---|---|
| F0 | Tạp hóa Mẫu, địa chỉ và điện thoại null, payment null, ngưỡng hạn và dự trữ 7, quyền giá tắt, kỳ bán 14, chu kỳ kiểm kê 30, tự khóa 15. |
| F1 | F0 có tài khoản thử A gồm BIN 970436, số 0000000000, tên NGUYEN VAN MAU. Tài khoản B dùng 970415, 0000000001, TIEM THU NGHIEM. Hóa đơn thử chờ chuyển khoản 37.000đ, mã lấy từ fixture. |
| F2 | Cửa hàng cũ chỉ có số tài khoản. Ca riêng cho ngưỡng 366 và trường hợp thiếu dòng cấu hình. |
| F3 | Chốt ngày D tại Việt Nam. Năm lô khác nhau còn tồn, hạn lần lượt D−1, D, D+6, D+7 và null. Thêm lô đã hết tồn có hạn D+1. N=7 cho 1 hết hạn và 2 sắp hết. N=8 cho 1 hết hạn và 3 sắp hết. N=1 chỉ lô D sắp hết. |
| F4 | Sản phẩm active, min_stock=10, tồn 3 lon, 1 lốc=6 lon, bán đã thanh toán 28 lon trong 14 ngày. Dự trữ 7 ngày cần 14−3=11 lon, làm tròn thành 2 lốc. Dự trữ 10 ngày cần 20−3=17 lon, thành 3 lốc. Dự trữ 1 ngày còn đủ hàng, không đề xuất mua. |
| F5 | Phiếu nhập 2 lốc × 30.000đ, 6 lon/lốc, giá mỗi lon 5.000đ. Dùng sản phẩm riêng cho lô, phiếu xuất hủy và hóa đơn. Ghi lại tồn, ID và trạng thái chứng từ trước khi đổi cờ. |

## 4. Ca API, dịch vụ và SQL

| ID | Thao tác | Kết quả bắt buộc |
|---|---|---|
| A01 | G, S, O1 gọi từng GET và PUT theo ma trận trên | Đúng status và tập trường. Từ chối không ghi dữ liệu. Kiểm tra nội dung JSON thực tế để phát hiện lộ số tài khoản qua API công khai. |
| A02 | Đọc F0, F1, F2 và trường hợp mất dòng | hasBankAccount lần lượt false, true, false. Payment 404, 200, 404. Khi mất dòng, báo 500 như hợp đồng. Không tạo dòng mới. |
| A03 | O1 thay đồng thời tên, địa chỉ, số điện thoại, payment, hai ngưỡng và quyền | 200, GET lại và kết nối SQL khác khớp sau trim. Version mới, updated_by là O1, updated_at trong khoảng ghi UTC. Chỉ một dòng id=1. |
| A04 | Tên rỗng, toàn khoảng trắng, dài 1/150/151. Địa chỉ null, trống, 300/301. Điện thoại 7/8/15/16, số 0 đầu, + đầu, + giữa, chữ | Biên hợp lệ theo R2 lưu nguyên nghĩa. Dữ liệu sai trả 400 đúng trường, không ghi phần hợp lệ. |
| A05 | BIN 5/6/7 chữ số. Số tài khoản 0/1/30/31 ký tự, có chữ, dấu cách giữa hoặc số 0 đầu. Tên 0/1/100/101. Bỏ riêng từng trường | R3, 400 cho từng đầu vào sai. Không tự ép sang số. Dữ liệu cũ sai vẫn sửa được. |
| A06 | F1 đổi A sang B, gửi thiếu payment, sau đó tắt bằng null có version đúng | Đổi xong chỉ trả B. Thiếu payment trả 400 và giữ B. Tắt xong cả ba cột NULL, cờ false và payment 404. |
| A07 | Mỗi ngưỡng thử 0, −1, 1, 365, 366, 1.5, null và thiếu. Thử bỏ cờ, gửi false và true | Chỉ số nguyên trong khoảng và boolean tường minh hợp lệ. Không thay false bằng mặc định hoặc ghi số sai. |
| A08 | O1 và O2 cùng đọc một version, lưu hai nội dung khác nhau đồng thời và thử lại version cũ | Đúng một 200 và một 409. Toàn bộ dòng thuộc lần thắng, kể cả audit. Thiếu version cũng 409. |
| A09 | Gửi thêm updatedBy giả, salesLookbackDays, idleLockMinutes, countIntervalDays. Ép lỗi SQL khi ghi hợp lệ trên container | Không ghi các giá trị ngoài phạm vi. Khi lỗi không báo thành công, kiểm tra lại rowversion và toàn bộ dòng không đổi. |
| A10 | F3 đổi 7 → 8 → 1, đọc tồn, tổng hợp hạn dùng, Tổng quan và cảnh báo nháp nhập | Khớp F3 theo từng lô và tổng, không tính lô hết tồn. Kiểm tra ranh giới ngày Việt Nam, không sửa hạn thật. |
| A11 | F4 đổi 7 → 10 → 1, đọc lại gợi ý | Lần lượt 2 lốc, 3 lốc, Chưa cần đặt. Cùng kỳ bán 14 ngày, không tạo phiếu đặt. |
| A12 | F5 dùng cùng phiên S khi quyền tắt → bật → tắt | So JSON phiếu nhập, lô, giá trị hạn dùng và xuất hủy. Trường bị hạn chế null hoặc ẩn khi tắt, đúng giá khi bật. Owner luôn thấy. |
| A13 | S đọc hóa đơn, lãi gộp và báo cáo giá trị tồn ở cả hai trạng thái | Hóa đơn không lộ giá vốn và lãi. Hai báo cáo trả 403. S vẫn không có quyền settings. |
| A14 | Đối chiếu F1, F3–F5 trước và sau lưu | Không đổi số tiền, trạng thái hóa đơn, số lượng lô, số dòng sổ kho hoặc chứng từ. Không tự xác nhận chuyển khoản. |

## 5. Màn hình và ca giao diện

```text
Tổng quan → Cửa hàng                 Menu bên → Cửa hàng
Cửa hàng                             [Tải lại]
Thông tin công khai                  Tên, địa chỉ, số điện thoại
Nhận chuyển khoản                    [Bật VietQR]
                                     BIN, số tài khoản, người nhận
Hạn dùng và đặt hàng                 Cảnh báo dưới [7] ngày
                                     Dự trữ        [7] ngày
Quyền nhân viên                      [ ] Cho xem giá nhập
                                     Mô tả ảnh hưởng tới kho và xuất hủy
[Hủy thay đổi]                       [Lưu thay đổi]
```

Một cột trên điện thoại, nhóm trường theo hàng trên màn hình rộng. Khi đổi người nhận, hiện ngân hàng hoặc BIN, số tài khoản và tên mới trước nút xác nhận. Tắt VietQR phải nêu rõ sẽ xóa thông tin nhận tiền. Khi bật quyền giá, liệt kê màn hình bị ảnh hưởng. Nếu thay cả hai, xác nhận chung một lần và chỉ gửi một PUT.

| ID | Thao tác | Kết quả |
|---|---|---|
| U01 | Mở đường dẫn với G, S, O1 | G sang đăng nhập. S không thấy lối vào, không gọi settings, có thông báo quyền. O1 vào được ở cả hai bố cục, bốn tab tác vụ vẫn còn. |
| U02 | Tải chậm, 500, F0, F2 và thử lại | Phân biệt đang tải, lỗi và chưa có tài khoản. Không cho lưu giá trị mặc định khi chưa đọc thành công. F2 chỉ rõ trường cần sửa. |
| U03 | Nhập sai từng trường A04–A07, sửa lại, hủy | Không PUT lúc sai. Lỗi gắn đúng ô, focus lỗi đầu tiên. Hủy khôi phục dữ liệu đã đọc. |
| U04 | Đổi A sang B, tắt VietQR, bật quyền giá. Hủy hoặc xác nhận | Hủy không gửi. Không tự xác nhận bằng Enter ở bước nhạy cảm. Khi xác nhận chỉ một PUT kể cả nhấn đúp, nút lưu khóa lúc chờ. |
| U05 | Thành công, tải lại, đăng xuất, vào ca bằng S | Tên mới trên đầu trang và trang đăng nhập. Không hiện form quản trị hoặc dữ liệu cache riêng của O1 cho S. |
| U06 | Hai máy cùng sửa, mất mạng sau gửi, 401 hoặc 403 | 409 báo cần tải lại, không tự ghi đè. Lỗi mạng không báo đã lưu, không tự gửi lại, cho đọc lại để đối chiếu. Mất quyền không giữ dữ liệu riêng trên màn hình. |
| U07 | S đã xem QR A, O1 cấu hình B rồi tắt. S mở lại hóa đơn trong 5 phút, mô phỏng mạng chậm và lỗi | Không hiện QR A trước khi có phản hồi mới. Mã B đúng BIN, số tài khoản, 37.000đ và mã hóa đơn. Sau tắt hoặc lỗi không còn QR, có thông báo. |
| U08 | Đổi ngưỡng hoặc quyền rồi quay lại màn hình liên quan | Sau lần đọc mới hiển thị đúng A10–A13. Không dùng giá hoặc QR cũ trong khi đang xác minh quyền và tài khoản. |
| U09 | 320, 390, 768, 1024, 1440 px, zoom 200%, bàn phím ảo | Không tràn ngang, tên dài và số 0 đầu đọc được. Cuộn tới nút lưu được, nút chính cao ít nhất 48 px. |
| U10 | Tab, Shift+Tab, Escape, trình đọc màn hình | Nhãn, đơn vị ngày, lỗi, trạng thái lưu được đọc. Focus không thoát hộp xác nhận, đóng trả đúng nơi, không dựa riêng vào màu. |

## 6. Playwright, bằng chứng và điều kiện nghiệm thu

| ID | Luồng qua trình duyệt, API và SQL thật |
|---|---|
| E01 | O1 cập nhật thông tin F0 → tải lại → đăng xuất → kiểm tra tên mới và phản hồi công khai không có trường ngân hàng. |
| E02 | F1 trên hai máy → đổi B → mở lại hóa đơn chờ ở S → kiểm tra nội dung QR bằng bộ đọc độc lập → tắt và mở lại. Không gọi dịch vụ bên ngoài hoặc xác nhận tiền. |
| E03 | O1 đổi hai ngưỡng → kiểm tra các con số F3 và F4 ở màn hình hạn dùng và gợi ý đặt hàng. |
| E04 | Dùng O1 và S độc lập → bật rồi tắt quyền → kiểm tra F5, hóa đơn và truy cập trực tiếp các trang bị cấm. |
| E05 | O1 và O2 cùng sửa → O1 lưu → O2 gặp xung đột → tải lại thấy kết quả của O1. |
| E06 | Lặp mở trang, sửa một trường, hủy và kiểm tra bàn phím, tràn ngang ở năm chiều rộng. |

Sau duyệt, khóa commit kế hoạch. Thêm xUnit, Vitest và Playwright trong các thư mục kiểm thử hiện có trước mã tính năng. Tách hành vi nền đã đạt khỏi RED do thiếu hành vi mới. Chạy lại GREEN và hồi quy UC-04/05/08, BR-08/17, đổi ca và điều hướng. Không thay expected để hợp thức hóa kết quả.

Báo cáo theo ID và commit, ghi rõ dữ liệu thật trong container hoặc mô phỏng. Đối chiếu network và console bằng Chrome DevTools, duyệt bố cục bằng Computer Use. Tắt thu trace, video và ảnh chứa thông tin tài khoản. Mục chưa chạy ghi Not run, gồm zoom, thiết bị thật và trình đọc màn hình nếu thiếu bằng chứng. Không kết luận nghiệm thu đầy đủ khi còn ca bắt buộc chưa đạt.
