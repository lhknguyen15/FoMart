# SignalR · Đồng bộ tồn kho và hóa đơn chờ giữa các máy

24/12/2026 · Nền develop `597cca7` sau PR #51. **Chờ duyệt D1–D6 và kết quả kỳ vọng. Chưa triển khai, chưa chạy các ca bên dưới.**

[Đặc tả §10 và §12, UC-04 đến UC-09](spec.md) · [Tự khóa phiên](adr/0013-idle-lock.md) · [Tự bù](adr/0014-stock-transfers.md) · [SePay sau SignalR](adr/0004-sepay-transfer-confirmation.md) · [Quy trình](dev-workflow.md)

## Mục tiêu và giới hạn

Thu ngân A giữ hóa đơn chuyển khoản. Thu ngân B đang bán thấy hóa đơn chờ, chủ tiệm C đang xem tồn thấy đúng số lượng sau khi B xác nhận. Không phải tải lại trang. Giỏ khách tiếp theo trên máy A được giữ nguyên.

Hiện `usePendingSales` đọc tối đa 20 hóa đơn mỗi 30 giây. Các thao tác ghi làm mới cache trên máy thực hiện. Vite chuyển tiếp HTTP qua `/api`. Cần kiểm tra kết nối thực qua proxy, cả lúc token xoay và lúc đổi ca.

Đợt này áp dụng cho một cửa hàng, một tiến trình API, tối đa năm người dùng. Không bao gồm xác nhận ngân hàng, báo cáo trực tiếp, đồng bộ hóa đơn ngoại tuyến, đồng bộ giỏ hay hạ tầng nhiều máy chủ. Không đề xuất migration mới.

## Quyết định cần duyệt

| ID | Đề xuất và tiêu chí nghiệm thu |
|---|---|
| D1 | Chủ tiệm và nhân viên đang đăng nhập đều nhận tín hiệu làm mới. Mỗi tab đang dùng có tối đa một kết nối. Một thay đổi thành công phải hiện đúng trên các màn hình đang mở có liên quan trong 3 giây ở mạng local ổn định, tính từ phản hồi thành công của máy ghi. Đây là ngưỡng đề xuất cho đợt này. |
| D2 | Hub `/api/hubs/changes` chỉ phát từ máy chủ. Sự kiện `DataChanged` chỉ có hai cờ boolean `stock`, `sales`, ít nhất một cờ bật. Không gửi mã, số tiền, giá vốn, sản phẩm, tên nhân viên hay thông tin phiên. Máy nhận đọc lại qua GET có phân quyền hiện hành. Không có phương thức để client yêu cầu phát tin. |
| D3 | Chỉ phát sau commit, tối đa một sự kiện cho mỗi giao dịch thực sự thay đổi dữ liệu thuộc phạm vi. Nhiều lần lưu trong cùng giao dịch vẫn gộp một lần. Rollback, từ chối và gửi lại đã xử lý không phát. Nếu phát lỗi sau commit, giữ kết quả nghiệp vụ, ghi cảnh báo đã loại thông tin nhạy cảm và cho máy nhận tự đối chiếu lại. |
| D4 | Giữ chu kỳ 30 giây cho danh sách chờ và bổ sung đối chiếu mỗi 30 giây cho dữ liệu tồn và hóa đơn đang hiển thị khi tab ở phía trước. Cả khi kết nối có vẻ bình thường vẫn có thể mất sự kiện. Kết nối lại, quay về tab hoặc có mạng lại thì đọc ngay. Thử nối lại có khoảng nghỉ tăng dần, tối đa 30 giây. Không tự gửi lại lệnh ghi. |
| D5 | Kiểm tra JWT và phiên còn hiệu lực khi kết nối, khi nối lại và trước khi phát cho phiên. Loại phiên bị thu hồi hoặc quá hạn. Không gia hạn phiên bằng heartbeat, kết nối hoặc GET nền. Đăng xuất, đổi ca hay khóa thì dừng kết nối, hủy lịch thử lại và bỏ qua phản hồi cũ. Không lưu token trong log, trace hoặc ảnh. |
| D6 | Giữ bộ lọc, vị trí cuộn, focus, giỏ và bản nháp. Không tự đóng xác nhận hoặc coi tín hiệu là bằng chứng đã nhận tiền. Nếu hóa đơn không còn chờ, hiển thị trạng thái do GET trả về và ngăn gửi lại. Máy chủ vẫn kiểm tra khi hai máy cùng xác nhận. |

### Phạm vi làm mới

| Giao dịch đã commit | stock | sales |
|---|---|---|
| Tạo hóa đơn chờ, bỏ chờ | Không | Có |
| Bán tiền mặt, xác nhận chờ, hủy hóa đơn đã thanh toán | Có nếu phát sinh biến động kho | Có |
| Hoàn tất hoặc hủy phiếu nhập có đảo kho, chuyển thủ công, xuất hủy đã ghi sổ, kiểm kê đã ghi chênh lệch | Có | Không |
| Bán có tự bù từ một hay nhiều kho | Có | Có |
| Sửa nháp, gửi chờ duyệt chưa ghi sổ, từ chối, kiểm kê không có biến động | Không | Không |

- Cờ tồn làm mới danh sách tồn, tồn từng vị trí và lô, thẻ kho, dữ liệu sản phẩm có tồn, gợi ý chuyển và lịch sử chuyển đang mở. Không ghi đè số đếm hoặc sửa snapshot kiểm kê.
- Cờ hóa đơn làm mới danh sách chờ, lịch sử và chi tiết đang mở. Giữ đúng trang và bộ lọc. Với truy vấn chưa mở, đánh dấu dữ liệu cũ để đọc lại khi cần.
- Nếu hai cờ cùng bật, gộp các lần đọc trùng khóa. Tín hiệu tới trong khi GET đang chạy phải dẫn đến kết quả cuối đúng kể cả khi GET cũ hoàn tất sau GET mới.

## Dữ liệu và kết quả tính trước

Mỗi ca bắt đầu lại từ F0 trên SQL Server tạm V001–V008. A và B là hai nhân viên khác nhau, C là chủ. D và E là hai nhân viên thêm cho ca tải. Tài khoản và dữ liệu tạo riêng theo bộ kiểm thử. A có giỏ nháp 2 gói bánh khác sản phẩm đang đo. Không tính giỏ nháp vào tồn.

F0 có một sản phẩm sữa theo hạn, đơn vị hộp, giá bán 10.000đ. Kệ 3 hộp lô K, kho sau 12 hộp lô W. Hạn K còn 5 ngày, W còn 10 ngày theo giờ Việt Nam. Không có hóa đơn chờ. Các số dưới đây chỉ tính cho sữa.

| Mốc | Thao tác và điểm bắt đầu | Kệ | Kho | Tổng | Chờ | Biến động mới |
|---|---|---:|---:|---:|---:|---|
| F1 | Từ F0, B tạo chuyển khoản 8 hộp, 80.000đ | 3 | 12 | 15 | 1 | Không |
| F2 | Từ F1, A xác nhận đã nhận tiền | 0 | 7 | 7 | 0 | Chuyển 5 W lên kệ, bán 3 K và 5 W |
| F3 | Từ F2, C hủy hóa đơn | 8 | 7 | 15 | 0 | Hoàn 3 K và 5 W ở kệ, giữ phiếu chuyển |
| F4 | Từ F1, B bỏ chờ | 3 | 12 | 15 | 0 | Không |
| F5 | Từ F0, chuyển 4 hộp lên kệ | 7 | 8 | 15 | 0 | Một cặp −4 và +4 cùng lô W |
| F6 | Từ F0, hai máy bán tiền mặt lần lượt 1 và 2 hộp | 0 | 12 | 12 | 0 | Hai hóa đơn, tổng −3 K |
| F7 | Từ F0, nhập thêm 6 vào kho rồi hủy phiếu nhập khi chưa dùng lô | 3 | 18 rồi 12 | 21 rồi 15 | 0 | +6 rồi −6 đúng lô mới |
| F8 | Từ F0, xuất hủy 1 K được duyệt, sau đó kiểm kê kệ còn 1 và duyệt giảm 1 | 2 rồi 1 | 12 | 14 rồi 13 | 0 | −1 K mỗi bước, không ghi khi mới gửi |

## API, giao dịch và kết nối

| ID | Thao tác | Kết quả cần kiểm |
|---|---|---|
| A01 | Kết nối bằng khách, JWT sai, phiên đã khóa và ba phiên F0 | Từ chối phiên sai. Ba phiên hợp lệ kết nối được. Gọi phương thức phát giả không tạo sự kiện. |
| A02 | Theo dõi F1 → F2 → F3 và nhánh F1 → F4 | Đúng cờ và số lượng sự kiện theo D2–D3. Ngay khi nhận, đọc SQL bằng kết nối độc lập thấy trạng thái đã chốt. Không có thông báo trung gian lúc tự bù. |
| A03 | F5–F8, thêm ca kiểm kê không chênh lệch và từ chối xuất hủy | Khớp bảng và sổ theo lô, vị trí. Không báo khi chưa thay đổi tồn. Kiểm tra cả nhập trực tiếp và nhận theo đơn. |
| A04 | Ép lỗi SQL sau khi đã lưu tự bù nhưng trước commit, thử chuyển thiếu hàng, gửi lại cùng khóa F5 | Lỗi giữ nguyên trạng thái ban đầu. Phiếu gửi lại trả mã cũ. Không phát thêm trong cả ba ca. Dùng một giao dịch thành công kế tiếp làm mốc kiểm tra bộ nhận. |
| A05 | A và B cùng xác nhận F1 | Một lần thành công, một lần 409, một tín hiệu hai cờ, đúng F2. Không nhân đôi phiếu chuyển hay trừ bán. |
| A06 | Giả lập bộ phát ném lỗi sau commit F5, ngắt mạng rồi nối lại | API vẫn trả thành công. Đúng một phiếu. Máy khác đọc lại được F5 dù không nhận tin. |
| A07 | Đổi PIN, khóa tài khoản, đổi ca, hết JWT rồi refresh hợp lệ, hết hạn nhàn rỗi trong khi vẫn nhận tin | Phiên cũ bị loại, không nhận tín hiệu mới sau khi thu hồi. Refresh không tạo kết nối trùng. Hạn không đổi khi không có thao tác. |
| A08 | Năm tài khoản mở đồng thời, phát F6 rồi 10 lần chuyển 1 hộp từ kho lên kệ | Cả năm cuối cùng thấy kệ 10, kho 2. Đủ 10 phiếu thủ công. Đo độ trễ sau thao tác cuối khi thay đổi liên tiếp và số GET. Kiểm tra lại sau khi đóng tab. |

## Giao diện và Playwright

Giữ nguyên cấu trúc màn hình hiện tại. Chỉ thêm trạng thái gọn khi gián đoạn, dùng chung trên các màn hình liên quan.

```text
Hóa đơn chờ                         [Làm mới]
Đang kết nối lại. Dữ liệu có thể chưa cập nhật.
HD…       8 hộp      80.000đ       [Xem]
```

| ID | Ca kiểm thử | Kết quả cần kiểm |
|---|---|---|
| U01 | Đang tải lần đầu, không có hóa đơn, mất kết nối, GET lỗi, thử lại | Phân biệt chưa tải, rỗng và lỗi. Hiện trạng thái bằng chữ, đọc được bằng trình đọc màn hình. Cho làm mới và tiếp tục bán khi API còn dùng được. |
| U02 | Nhận lặp, đảo thứ tự, nhận khi đang tải, phản hồi cũ về sau, chuyển nhanh giữa các trang | Không cộng trừ cục bộ. Không gắn trùng bộ lắng nghe. Đúng dữ liệu cuối, bộ lọc và focus. |
| U03 | Giữ giỏ 2 gói, bản nháp chuyển, phiếu đếm và hộp xác nhận đang mở khi tín hiệu tới | Không mất dòng hay số đã nhập, không tự xác nhận. Hóa đơn được máy khác xử lý có thông báo rõ. |
| U04 | Đổi ca giữa GET, khóa phiên khi đang nối lại, đóng và mở tab | Không hiển thị dữ liệu tài khoản trước, không lặp lỗi hay âm thầm kéo dài phiên. |
| E01 | A và B dùng hai phiên trình duyệt độc lập. B tạo F1 qua UI, A đang ở màn bán. A xác nhận, B xem chi tiết. C mở tồn trong phiên thứ ba | F1 và F2 tự hiện trong 3 giây. Không reload, đổi focus hay bấm làm mới. Đối chiếu F2 với API và sổ kho. |
| E02 | Từ F2, C hủy qua UI. Chạy lại từ F1 để bỏ chờ và F0 để chuyển F5 | Đúng F3, F4, F5. Theo dõi sự kiện và GET sau ghi để phân biệt với cập nhật định kỳ. |
| E03 | Chặn riêng kênh SignalR, giữ HTTP. B làm F5 rồi bỏ chặn. Lặp lại với mất mạng toàn tab | Trạng thái gián đoạn, làm mới thủ công được khi còn HTTP. Kiểm tra đọc bù theo D4, không tạo chứng từ trùng. |
| E04 | A giữ giỏ, C khóa A rồi B đăng nhập trên máy A. Thử lại với ngưỡng tự khóa 1 phút, chỉ có tin nền | Phiên hết hạn đúng lịch. Không lộ giỏ hoặc phản hồi cũ sang tài khoản B. |
| E05 | 320, 390, 768, 1024 và 1440 px, zoom 200%, Tab, Enter, Escape, trình đọc màn hình | Trạng thái không che nút thanh toán, không tràn ngang, không giật focus. Nút chính cao tối thiểu 48 px. Không lặp thông báo cho mỗi lần thử nối. |

### Cách ghi bằng chứng sau duyệt

1. Khóa kế hoạch tại commit đã duyệt. Viết và commit riêng xUnit, Vitest và Playwright trước mã tính năng. Ghi RED cho kết nối thiếu và UI không cập nhật khi không reload. Không chấp nhận lỗi dựng môi trường làm RED.
2. Chạy kiểm thử qua Kestrel và Vite trên SQL Server tạm. Xác minh mã cửa hàng thử trước mọi thao tác ghi. Chờ kết nối sẵn sàng trước khi đo. Dùng cùng đồng hồ đơn điệu của tiến trình Playwright cho phản hồi ghi và kết quả hiển thị. Nếu UI đã đúng khi nhận phản hồi thì ghi độ trễ bằng 0. Tách phép đo sự kiện khỏi chu kỳ 30 giây. Không đưa token, PIN hoặc URL chứa token vào báo cáo.
3. Lưu GREEN theo ID, thời gian, số sự kiện, số GET và đối chiếu SQL. Hồi quy bán, hủy, nhập, chuyển, kiểm kê, xuất hủy, tự khóa và đổi ca. Kiểm tra network và console bằng Chrome DevTools. Ghi riêng các ca thủ công chưa chạy, bao gồm thiết bị thật và trợ năng.
