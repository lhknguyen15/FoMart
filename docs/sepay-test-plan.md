# SePay · Kế hoạch kiểm thử trước triển khai

**25/12/2026 · Chờ duyệt D1–D7.** Mốc develop `b81a34a` sau PR #53. UC-05, UC-06, UC-11, SC-03, SC-15, BR-01/03/05/18, [ADR-0004](adr/0004-sepay-transfer-confirmation.md), [ADR-0015](adr/0015-realtime-sync.md). Các điểm khác ADR dưới đây chỉ là đề xuất. Chưa tạo migration, cấu hình webhook hoặc kết nối tài khoản thật.

## Quyết định cần duyệt

| ID | Đề xuất và tiêu chí chấp nhận |
|---|---|
| D1 | Chủ bật hoặc tắt tại Cài đặt cửa hàng, mặc định tắt. Chỉ bật khi có VietQR đủ thông tin, ánh xạ ngân hàng được hỗ trợ và bí mật trên máy chủ. Chặn thay đổi tài khoản khi đang bật hoặc còn hóa đơn chờ. Khi tắt vẫn xem được lịch sử, giữ VietQR tự dựng và nút Đã nhận tiền. Không hồi tố hóa đơn lập trước lần bật gần nhất. |
| D2 | Đề xuất thay API Key trong ADR bằng **HMAC-SHA256** trên HTTPS. Chỉ chấp nhận chữ ký đúng trên thân gốc và thời điểm ký lệch tối đa 300 giây. Khóa chỉ ở User Secrets hoặc biến môi trường. Không hạ xuống chế độ không xác thực. Kiểm tra thêm ngân hàng, số tài khoản kể cả số 0 đầu, chiều tiền, thời gian giao dịch và nội dung. Chưa gọi API v2 bằng ID số của webhook. Chỉ triển khai thật sau khi xác minh định dạng và gói SePay của tiệm. |
| D3 | Chỉ tự khớp tiền vào đúng tài khoản, VND nguyên dương, một mã duy nhất dạng HD và 8 chữ số ASCII, không phân biệt hoa thường, cho phép chữ mô tả hai bên, không cắt chuỗi số dài hơn. Mã trích sẵn nếu có phải đồng nhất với nội dung. Không đoán khi nhiều mã, mã lạ, giờ giao dịch trước khi lập hóa đơn hoặc tài khoản phụ chưa hỗ trợ. Dùng giờ Việt Nam của giao dịch để so sánh tới giây, lưu UTC. |
| D4 | Đủ hoặc dư thì thanh toán đúng tổng hóa đơn, ghi riêng phần dư để chủ xử lý. Thiếu thì giữ chờ, hiện số thiếu, không tự cộng nhiều lần chuyển. Nếu đã có khoản thiếu hoặc khoản chờ kiểm hàng, khoản kế tiếp vào đối soát. Người bán luôn có thể xác nhận tay sau khi kiểm tra tiền thực nhận. Hàng chỉ còn lô hết hạn phải qua bước xác nhận BR-05, không thu lần hai. |
| D5 | Đề xuất chỉ chủ tiệm xem danh sách đối soát và gán tay giao dịch chưa khớp cho một hóa đơn chuyển khoản chờ đủ điều kiện. Nhân viên chỉ thấy trạng thái, mã và số tiền liên quan đến bán hàng. Đây là lựa chọn giữa hai mô tả quyền khác nhau trong ADR-0004. Hiển thị rõ phần mô tả cần thiết đã che thông tin nhạy cảm và mã giao dịch để chủ kiểm tra trước khi gán. Cấm gán lại hoặc chuyển liên kết đã chốt. Ghi người thao tác, thời điểm và lý do. |
| D6 | Dùng ID SePay duy nhất. Webhook đến sau xác nhận tay hoặc khi đã trả bằng giao dịch khác được đánh dấu cần đối soát, chưa kết luận khách trả hai lần. Hóa đơn đã hủy có khoản vào xác định hoặc hủy sau khi đã khớp thì chuyển sang cần xem xét hoàn. Không tự hoàn tiền, mở lại hóa đơn hay trừ kho lần nữa. |
| D7 | Một giao dịch SQL ngắn cho ghi nhận giao dịch, đổi trạng thái và sổ kho. Dùng chung quy tắc xác nhận tay. Giữ người lập hóa đơn, ghi rõ nguồn tự động SePay và phân biệt với người xác nhận tay. Đề xuất dùng người lập làm khóa liên kết nghiệp vụ cho chứng từ kho tự động, kèm nguồn tự động hiển thị rõ, không giả lập phiên người dùng. Chỉ phát cờ SignalR sau commit. Đề xuất lưu dữ liệu cần đối soát đã che thông tin nhạy cảm và dấu vết so trùng thay cho lưu toàn bộ payload gốc như ADR. |

## Giao tiếp và điều kiện vận hành

- [Webhook SePay](https://developer.sepay.vn/vi/sepay-webhooks/tich-hop-webhook), [xác thực](https://developer.sepay.vn/vi/sepay-webhooks/xac-thuc), [bảo mật](https://developer.sepay.vn/vi/sepay-webhooks/bao-mat), [gửi lại](https://developer.sepay.vn/vi/sepay-webhooks/xu-ly-loi). Đọc `X-SePay-Timestamp` và `X-SePay-Signature` theo hợp đồng nhà cung cấp. Tách thời điểm ký khỏi thời điểm giao dịch. Mục tiêu phản hồi dưới 3 giây trên máy thử, trong hạn 30 giây của nhà cung cấp.
- [Chi tiết giao dịch v2](https://developer.sepay.vn/vi/sepay-api/v2/giao-dich/chi-tiet) dùng UUID, trong khi webhook mô tả `id` số nguyên. Không tự chuyển kiểu hoặc suy ra UUID. Nếu cần xác minh độc lập qua API, phải chốt ánh xạ và quyền truy cập trước khi bật. Đối chiếu [bảng giá](https://sepay.vn/bang-gia.html), ngân hàng, hạn mức và khả năng dùng HMAC trước chạy thật. Không giả định gói miễn phí đáp ứng yêu cầu.
- Dự kiến POST `/api/payments/sepay/webhook` không dùng JWT, bắt buộc xác thực nhà cung cấp. Sau commit hoặc khi nhận lại bản giống hệt, trả HTTP 200 và `{"success":true}` riêng cho SePay. Lỗi ghi tạm thời trả 503, không xác nhận thành công trước commit. Webhook hợp lệ khi tắt, tiền ra hoặc sai tài khoản được bỏ qua với 200, không lưu nội dung ngân hàng, có bộ đếm lý do. Cảnh báo chủ khi tắt rằng cần kiểm tra thủ công các giao dịch đến trong thời gian tắt.
- Dự kiến GET `/api/payments`, POST `/api/payments/{id}/assign` chỉ chủ, có phân trang và kiểm tra phiên bản khi gán. Tái sử dụng cài đặt có row version, danh sách chờ và chi tiết hóa đơn hiện có. Không đẩy payload, tài khoản hay bí mật qua hub. API ứng dụng vẫn dùng envelope hiện tại.
- Dự kiến V009 sau duyệt, không sửa V001–V008. Ràng buộc duy nhất cho ID nhà cung cấp và tối đa một khoản chốt tự động trên một hóa đơn. Tách trạng thái tiền và trạng thái hóa đơn, kể cả chờ kiểm hàng. Không thay dữ liệu lịch sử. Nếu tự bù đã bắt đầu rồi gặp BR-05, phải hoàn tác cả phần tự bù trước khi lưu trạng thái chờ kiểm hàng. Chốt schema, quyền, nguồn ghi sổ và cập nhật ADR trước khi viết test tự động.

## Dữ liệu chuẩn và kết quả tính độc lập

Mỗi ca dựng mới SQL Server tạm V001–V008 rồi áp dụng migration thử. F0 có chủ C, hai nhân viên A và B. Không có hóa đơn hoặc khoản thu khác trong kỳ. Bật lúc 08:55 ngày 25/12/2026 giờ Việt Nam. Ngân hàng thử có ánh xạ Vietcombank → 970436, số giả `001234567890`. A lập hóa đơn chuyển khoản chờ `HD00001234` lúc 09:00. Sữa giá 10.000đ/hộp, bán 8 hộp, tổng 80.000đ. Kệ 3 hộp lô K còn hạn 5 ngày, kho sau 12 hộp lô W còn hạn 10 ngày. Doanh thu đầu kỳ bằng 0. Đồng hồ server cố định lúc 09:02:05 giờ Việt Nam khi kiểm API, chữ ký tạo từ bí mật thử trong bộ test.

```json
{
  "id": 901001, "gateway": "Vietcombank", "accountNumber": "001234567890",
  "transactionDate": "2026-12-25 09:02:00", "transferType": "in",
  "transferAmount": 80000, "content": "CK hd00001234 tai quay",
  "code": null, "subAccount": "", "referenceCode": "TEST901001",
  "description": "FoMart test", "accumulated": 80000
}
```

| Mốc | Thay đổi độc lập từ F0 nếu không ghi khác | Hóa đơn và giao dịch | Kệ / kho / doanh thu |
|---|---|---|---|
| F1 | Bản chuẩn | Đã trả, một khoản khớp. Chuyển 5 W rồi trừ 3 K và 5 W | 0 / 7 / 80.000đ |
| F2 | 85.000đ | Đã trả, dư 5.000đ, hiện cho chủ | 0 / 7 / 80.000đ |
| F3 | 65.000đ | Chờ, thiếu 15.000đ. Thêm ID khác 15.000đ vẫn cần đối soát | 3 / 12 / 0đ |
| F4 | Nội dung không mã | Chưa khớp. C gán đúng một lần thì thành F1 | Trước gán 3 / 12 / 0đ |
| F5 | Đổi F0 thành 8 K trên kệ và 7 W trong kho, cả hai hết hạn | Đã nhận, chờ kiểm hàng. Xác nhận kiểm hàng một lần mới ghi bán | Trước kiểm 8 / 7 / 0đ, sau kiểm 0 / 7 / 80.000đ |
| F6 | B bỏ chờ rồi tiền tới | Đã hủy, cần xem xét hoàn, không đảo tồn | 3 / 12 / 0đ |
| F7 | C hủy sau F1 | Hoàn 3 K và 5 W vào kệ, giữ phiếu chuyển, cần xem xét hoàn | 8 / 7 / 0đ |
| F8 | B xác nhận tay trước khi tiền tới | Đã trả, có một giao dịch cần đối soát, không tự hoàn | 0 / 7 / 80.000đ |

## Kiểm thử domain, API và SQL

| ID | Thao tác | Kết quả phải thấy |
|---|---|---|
| A01 | Chạy migration trên bản trống và bản có hóa đơn, kiểm chứng phiên bản cũ | Mặc định tắt, giữ nguyên số liệu, mã và checksum cũ. Luồng thủ công vẫn hoạt động. |
| A02 | Khách, nhân viên, chủ thiếu khóa, thiếu VietQR, cấu hình cũ, đổi tài khoản khi còn chờ | API quản trị lần lượt trả 401, 403, 400, 400, 409, 409. Không lưu dở, không trả bí mật. |
| A03 | Thiếu/sai chữ ký, sửa thân sau ký, lệch 301 giây, chỉ có JWT hoặc API Key. Thử đúng ±300 giây | Từ chối 401, không ghi. Hai biên hợp lệ trên fixture riêng được xử lý. Thiếu cấu hình khóa máy chủ khi đang bật trả 503. |
| A04 | JSON lỗi đã ký, ID thử 0, số âm, lẻ, tràn số, ngày sai, chiều lạ | 400, không ghi hoặc phát tín hiệu. Tiền ra, sai ngân hàng, mất số 0 đầu hoặc đang tắt không đổi dữ liệu. |
| A05 | Mã thường/hoa, nhiều mã, mã có 9 chữ số, mã không tồn tại, code mâu thuẫn, tiền đến trước hóa đơn hoặc trước lần bật | Chỉ mã rõ ràng đúng thời gian mới tự khớp. Giao dịch vào đúng tài khoản nhưng mơ hồ chuyển đối soát, không tự gán. |
| A06 | F1–F4, F8. Đọc hóa đơn, chi tiết giao dịch, báo cáo và thẻ kho bằng kết nối khác | Đúng từng mốc. F1 có một phiếu tự bù, cặp −5/+5 và hai dòng bán −3/−5. Giờ giao dịch 02:02 UTC, thời điểm chốt doanh thu theo lúc xác nhận như luồng tay. |
| A07 | F5–F7. Bấm kiểm hàng hai lần, hủy khi đang chờ kiểm | Không bán lô hết hạn ngầm. Lần hai 409, không ghi thêm. Hủy khi đã có tiền phải giữ dấu vết xem xét hoàn. |
| A08 | Phát đồng thời 10 bản F1, ký lại cùng ID. Gửi tiếp cùng ID khác số tiền | Một bản ghi, một lần trừ, một lần phát. Bản giống nhau đều nhận 200. Bản mâu thuẫn trả 409, cảnh báo chủ, giữ nguyên bản cũ. |
| A09 | Hai ID khác nhau cùng mã, webhook đua xác nhận tay, đua hủy, hai phiên chủ gán cùng giao dịch | Đúng một bên chốt bán. Khoản thứ hai vào đối soát. Hủy trước cho F6, hủy hợp lệ sau cho F7. Một lệnh gán thắng, lệnh cũ 409. |
| A10 | Lỗi SQL sau tự bù trước commit, mất phản hồi sau commit, bộ phát lỗi | Trước commit hoàn tác toàn bộ, gửi lại đạt F1. Sau commit không trừ lại, mất tin thì GET đọc bù. Không phát khi rollback. |
| A11 | Nhân viên đọc/gán trực tiếp, khóa tài khoản, kiểm log, JWT và hub | Từ chối 403 hoặc 401. Không lộ thân gốc, bí mật hay dữ liệu ngân hàng ngoài trường VietQR đã được phép. Chỉ đổi trạng thái tiền thì phát cờ bán, ghi kho thì thêm cờ tồn. |
| A12 | C thử gán cho hóa đơn tiền mặt, khoản thiếu tiền, đã chốt, tài khoản phụ không hỗ trợ. Gán F4 hợp lệ | Từ chối mọi ca không đủ điều kiện. F4 có người gán và lý do, không sửa số tiền. Đọc lại và gửi lại không nhân bản. |

## Luồng giao diện đề xuất

```text
Cài đặt cửa hàng · Chủ tiệm
[ ] Tự xác nhận chuyển khoản qua SePay
Tài khoản nhận  ••••7890     [Lưu thay đổi]

Bán hàng · Chủ tiệm và nhân viên
HD00001234   80.000đ   Chờ chuyển khoản     [Đã nhận tiền]
HD00001234   Đã nhận 65.000đ · Thiếu 15.000đ
HD00001234   Đã nhận đủ · Chờ kiểm hàng    [Đã kiểm hàng, vẫn bán]

Đối soát chuyển khoản · Chủ tiệm
[Chưa khớp] [Thiếu tiền] [Cần kiểm tra] [Cần xem xét hoàn]
09:02    80.000đ    Chưa khớp              [Chọn hóa đơn]
HD00001234 · 80.000đ    Lý do ...          [Quay lại] [Xác nhận gán]
```

| ID | Ca component và Playwright | Kết quả |
|---|---|---|
| U01 / E01 | C mở cài đặt, thử thiếu khóa, bật rồi tải lại, lưu từ tab cũ, tắt | Hiển thị điều kiện thiếu, không có ô nhập khóa. Xử lý 409 rõ ràng. Khi tắt vẫn bán bằng VietQR và xác nhận tay. |
| U02 / E02 | A giữ giỏ 2 gói bánh, B thay A lập hóa đơn F0 qua UI, gửi F1 từ bộ thử, C mở tồn | Trong 3 giây sau phản hồi, B thấy đã trả, A mất dòng chờ, C thấy tồn 7. Thông báo đúng mã và tiền, phản hồi âm thanh có sẵn tối đa một lần khi được phép. Giữ focus, giỏ và phiên. |
| U03 / E03 | F2, F3, F5. Tải lại, nhận lặp, xác nhận kiểm hàng | Không dùng riêng màu hoặc âm thanh. Phân biệt dư, thiếu và đã nhận chờ kiểm. Không nhắc thu lại. |
| U04 / E04 | C lọc danh sách, xem F4, hủy thao tác, gán rồi gửi lại. A mở URL trực tiếp | Có trạng thái đang tải, rỗng, lỗi và thử lại. Xác nhận hiện mã, số tiền và lý do. Nhân viên bị chặn cả trang và API. |
| U05 / E05 | Tắt hub hoặc mất mạng, nhận F1, nối lại. F6–F8. Đổi người dùng | GET đối chiếu ngay khi nối lại và định kỳ 30 giây nếu mất tin. Không phát lại thông báo cũ, không rò dữ liệu chủ, không có nút hoàn tự động. |
| U06 / E06 | 320, 390, 768, 1024, 1440 px, zoom 200%, Tab, Enter, Escape và trình đọc màn hình | Không tràn ngang hoặc che nút thanh toán. Nút chính tối thiểu 48 px, cảnh báo đọc được, đóng hộp trả focus về nút mở. |

## Trình tự sau duyệt

1. Khóa commit được duyệt, cập nhật khai báo thư mục trong CLAUDE.md và chốt ADR, API, schema. Viết xUnit, Vitest, Playwright thành commit test riêng. Ghi RED theo hành vi thiếu trên host chạy được.
2. Triển khai theo thứ tự quy tắc thuần, lưu trữ, xử lý giao dịch, API, giao diện. Chỉ chạy migration trên database thử. Dùng payload ký cục bộ, không mở tunnel, không gửi tiền và không dùng khóa thật.
3. Chạy GREEN, hồi quy bán, hủy, báo cáo, chuyển kho, phiên, cài đặt và SignalR. Lưu JUnit, số dòng sổ kho, trạng thái và bằng chứng trực quan. Ghi rõ ca chưa chạy. Chỉ lên lịch thử nhà cung cấp và thiết bị thật sau khi có môi trường được phép.
