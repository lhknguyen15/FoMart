# Ca bán và doanh thu cá nhân · UC-05, UC-10, UC-11

**Đề xuất ngày 26/12/2026.** Đã có [bản triển khai nháp và kết quả ngày 30/12](sales-shifts-test-results.md), chờ chủ dự án xác nhận D1–D5 trước khi triển khai thực tế. Căn cứ [phân quyền và báo cáo](spec.md), [phiên nhân viên](adr/0011-staff-sessions.md), [khóa khi không dùng](adr/0013-idle-lock.md) và [SePay](adr/0016-sepay.md).

## Quyết định cần duyệt

| Mã | Đề xuất | Hệ quả |
| --- | --- | --- |
| D1 | Mở và đóng ca bằng tay khi có mạng. Mỗi tài khoản có tối đa một ca mở chung cho các máy. Cho phép ca qua đêm. | Đăng nhập lại, tự khóa, đổi PIN và đổi người trên máy không tự kết thúc ca. Chủ tiệm có thể đóng hộ, phải ghi lý do và người thực hiện. |
| D2 | Mở ca là tùy chọn trong bản đầu. Hiện rõ **Đang bán ngoài ca** khi chưa mở. | Vẫn bán được nếu quầy cũ chưa cập nhật. Đơn ngoài ca có trong báo cáo cửa hàng, không gán ngược vào ca tiếp theo. Chủ tiệm có thể đối chiếu tổng ngoài ca. |
| D3 | Gắn hóa đơn với ca của người lập khi máy chủ nhận đơn trực tuyến. Khi giao ca, giữ nguyên số liệu đã chốt và hiển thị riêng số hiện tại. | Đơn chờ chưa tính tiền. Chuyển khoản nhận muộn cộng vào số hiện tại của ca gốc. Hủy trừ khỏi số hiện tại của ca gốc. Báo cáo ngày của cửa hàng vẫn theo ngày nhận tiền và trạng thái hiện tại. |
| D4 | Quầy lưu mã ca cùng đơn tiền mặt ngoại tuyến. Đơn gửi sau khi đóng chỉ được tính vào ca gốc khi đúng người, đúng ca và thời điểm thu hợp lệ. | Đơn gửi muộn không sửa số bàn giao. Nếu ca không khớp, giữ đơn để đối soát, không tự gán ca đang mở. Đơn cũ chưa có mã ca vẫn theo luồng ngoài ca. |
| D5 | Nhân viên chỉ xem ca mình. Chủ tiệm xem các ca và đóng hộ. | Không cấp thêm quyền đọc báo cáo cửa hàng, giá vốn, lợi nhuận hoặc dữ liệu ca của đồng nghiệp. Chưa làm quản lý tiền đầu ca, nộp quỹ, chấm công hoặc tính lương. |

**Điểm cần phân biệt.** Tiền mặt trong báo cáo là tổng giá trị hóa đơn tiền mặt đã thanh toán. Khách đưa 100.000đ cho đơn 80.000đ thì doanh thu là 80.000đ. Khoản chuyển dư, chuyển thiếu và hoàn tiền ngân hàng xử lý theo luồng đối soát hiện có. Không dùng doanh thu ca làm số tiền thực tế trong két.

## Bộ dữ liệu đối chiếu độc lập

Giờ Việt Nam. An (ID 2) mở ca A lúc 22h ngày 25/12, đóng lúc 06h ngày 26/12. Bình (ID 3) mở ca B lúc 05h30 ngày 26/12. Hai người có thể bán cùng lúc. Không có nghiệp vụ khác. Các mốc dưới đây đều trong tháng 12/2026.

| Đơn | Lập bởi | Số tiền | Tình huống |
| --- | --- | ---: | --- |
| H0 | An | 15.000 | Tiền mặt trước khi mở ca A, 21h50 ngày 25 |
| H1 | An | 80.000 | Tiền mặt 22h05 ngày 25, khách đưa 100.000 |
| H2 | An | 120.000 | Lập 23h50 ngày 25, nhận chuyển khoản 00h05 ngày 26 |
| H3 | An | 50.000 | Lập 05h55 ngày 26, Bình xác nhận chuyển khoản 06h10 |
| H4 | An | 20.000 | Tiền mặt 05h ngày 26, chủ tiệm hủy 06h20 |
| H5 | An | 0 | Đã thanh toán tiền mặt lúc 05h10 ngày 26 |
| H6 | An | 30.000 | Một máy khác thu tiền mặt ngoại tuyến lúc 05h40, đồng bộ 06h30 ngày 26 rồi gửi lại |
| H7 | Bình | 70.000 | Tiền mặt lúc 05h45 ngày 26 |

| Mốc đọc ca A | Đã trả | Tiền mặt | Chuyển khoản | Doanh thu | Chờ |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chốt 06h00 | 4 | 100.000 | 120.000 | 220.000 | 1 |
| Sau H3 | 5 | 100.000 | 170.000 | 270.000 | 0 |
| Sau hủy H4 | 4 | 80.000 | 170.000 | 250.000 | 0 |
| Sau H6 và gửi lại | 5 | 110.000 | 170.000 | 280.000 | 0 |

Số bàn giao của A luôn là 220.000đ. Chênh lệch cuối cùng +60.000đ gồm +50.000đ, −20.000đ và +30.000đ. Ca B là 70.000đ. Ngoài ca là 15.000đ. Đối chiếu toàn tiệm sau cùng theo ngày nhận tiền, ngày 25 là 95.000đ và ngày 26 là 270.000đ. Tổng hai ngày bằng 365.000đ, khớp 280.000 + 70.000 + 15.000.

## Luồng và bố cục dự kiến

Từ **Bán hàng → Ca của tôi**, người bán mở ca, bán như bình thường, kiểm tra đơn chờ và xác nhận đóng. Khi có đơn chưa đồng bộ trên máy, hiển thị số đơn và yêu cầu đồng bộ hoặc đối soát trước khi đóng tại máy đó. Nêu rõ không thể biết hàng đợi trên máy khác. Chủ đóng hộ phải thấy cảnh báo này.

```text
Ca của tôi                         [Làm mới]
Đang mở · An · 22h00 ngày 25/12
Doanh thu đã nhận                 220.000đ
Tiền mặt            Chuyển khoản
100.000đ            120.000đ
4 đã trả · 1 chờ chuyển khoản (50.000đ)
[Xem đơn chờ]                    [Đóng ca]

Ca đã đóng · 06h00 ngày 26/12
Khi bàn giao                       220.000đ
Hiện tại                           280.000đ
Sau bàn giao                       +60.000đ
[Xem 3 thay đổi]               [Lịch sử ca]
```

## Kiểm thử API và SQL Server riêng

| Mã | Thao tác | Kết quả cần đạt |
| --- | --- | --- |
| A01 | Chưa đăng nhập, phiên hết hạn, nhân viên đọc hoặc đóng ca người khác, giả ID người bán | 401 khi chưa xác thực, 403 khi sai quyền. Lấy người thao tác từ phiên máy chủ. Không trả số liệu người khác |
| A02 | Hai máy cùng mở cho An, mất phản hồi rồi gửi lại cùng mã thao tác | Một ca duy nhất. Gửi lại cùng yêu cầu trả ca đã mở. Yêu cầu khác khi đã mở trả 409 |
| A03 | Tự khóa, đổi PIN, đăng nhập lại, đổi sang Bình, khóa tài khoản An | An quay lại vẫn thấy ca của mình khi tài khoản hợp lệ. Bình không thấy ca A. Chủ có thể đóng hộ An với lý do |
| A04 | Chạy H0–H7 theo từng mốc và gửi lại H6 | Khớp cả bốn dòng số liệu, không nhân đôi đơn, không sửa số bàn giao. Tổng ngày khớp báo cáo hiện có |
| A05 | Đóng cùng lúc ghi đơn hoặc xác nhận SePay | Thứ tự giao dịch quyết định kết quả. Mỗi khoản chỉ xuất hiện một lần. Nếu số đã xem thay đổi trước khi chốt, trả 409 và yêu cầu xem lại |
| A06 | Quầy còn giữ ca cũ khi ca mới đã mở, đơn ngoại tuyến sai chủ hoặc ngoài khoảng mở ca | Không chuyển đơn vào ca mới. Giữ nội dung và mã đơn để đối soát. Ca đóng dùng khoảng từ lúc mở đến trước lúc đóng |
| A07 | Đóng hai lần, mất phản hồi, đóng ca rỗng | Chỉ một lần ghi số bàn giao. Gửi lại cùng thao tác trả đúng kết quả. Ca rỗng có các tổng bằng 0 |
| A08 | Đơn chờ nhận thiếu, hủy trước thanh toán, đã trả rồi hủy, khoản dư | Chỉ cộng giá trị đơn đang ở trạng thái đã trả. Không cộng riêng giao dịch ngân hàng. Không tự hoàn tiền |
| A09 | Đọc lịch sử sau khi đổi tên, tài khoản trùng tên hoặc bị khóa | Gắn theo ID người lập. Tên hiển thị theo hồ sơ hiện hành. Không mất lịch sử, không gộp theo tên |
| A10 | Áp dụng migration trên bản V010 có dữ liệu và chạy lại hồi quy | Giữ nguyên hóa đơn cũ, sổ kho, doanh thu ngày và quyền hiện có. Không tự tạo ca lịch sử |

## Kiểm thử giao diện và Playwright

| Mã | Tình huống | Kết quả cần đạt |
| --- | --- | --- |
| U01 | Chưa mở ca, đang tải, ca rỗng, lỗi mạng | Phân biệt bốn trạng thái, có nút thử lại. Không hiển thị 0 thay cho dữ liệu chưa tải |
| U02 | Xem trước đóng ca, quay lại, bấm liên tiếp, máy khác vừa thu tiền | Không chốt nếu chưa xác nhận. Khóa nút khi gửi, tải lại khi có xung đột, không tự gửi lại số đã thay đổi |
| U03 | Ngoại tuyến và hàng đợi cục bộ | Không mở hoặc đóng khi mất mạng. Bán tiền mặt vẫn giữ mã ca cùng đơn. Hiển thị số đơn chưa gửi và đường tới đối soát |
| U04 | Đổi người khi đang tải báo cáo, truy cập URL ca người khác | Xóa dữ liệu cũ ngay. Không để phản hồi chậm làm hiện lại doanh thu người trước |
| U05 | 360, 768 và 1280 px, zoom 200%, bàn phím và trình đọc màn hình | Không tràn ngang, nút chính tối thiểu 48 px, tiêu điểm trở về nút mở sau khi đóng hộp thoại. Đọc được trạng thái và số tiền bằng chữ |
| E01 | Hai trình duyệt độc lập, API thật và SQL Server riêng, chạy H0–H7 | Đối chiếu hai tài khoản, báo cáo ngày, số chốt, điều chỉnh sau chốt và sổ kho. Không dùng database FoMart đang làm việc |

Sau khi duyệt D1–D5 và các kết quả trên, khóa kế hoạch theo commit, chốt hợp đồng API và thiết kế migration. Viết kiểm thử tự động trước code tính năng và lưu kết quả thất bại, sau đó triển khai backend và giao diện. Không áp dụng migration vào database người dùng trong bước lập kế hoạch.
