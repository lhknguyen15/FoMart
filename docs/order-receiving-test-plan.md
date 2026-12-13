# Nhận hàng theo phiếu đặt · Kế hoạch kiểm thử UC-04

13/12/2026 · **Chờ duyệt R1–R6, hợp đồng API, dữ liệu và kết quả kỳ vọng.** Chưa chạy các ca dưới đây. Nền develop tại `49e04ba` sau [PR #39](https://github.com/lhknguyen15/FoMart/pull/39).

[UC-04, SC-09/10, BR-02/03/08/09/10/11/12](spec.md) · [Luồng 13.2](module-workflows.md) · [Nhập trực tiếp](module-notes/purchasing.md) · [ADR-0009](adr/0009-purchase-order-confirmation.md) · [Quy trình test trước](dev-workflow.md).

**Tiêu chí chính.** Người nhận biết chính xác còn thiếu hoặc thừa bao nhiêu sau mỗi chuyến, kể cả giao khác quy cách. Chỉ hoàn tất hoặc đảo phiếu nhập thành công mới đổi tồn và tiến độ đơn đặt. Không thay đổi số đặt hay tin nhắn đã chốt. Luồng nhập trực tiếp vẫn dùng được.

## 1. Quyết định đề xuất

| Mã | Hành vi cần duyệt |
|---|---|
| R1 · Liên kết | Một phiếu nhập gắn tối đa một phiếu đặt. Một đơn có thể nhận nhiều chuyến, mỗi chuyến một vị trí. Chọn đơn khi tạo nháp hoặc khi nháp còn trống. Tự điền và khóa nhà cung cấp (NCC) theo đơn. Đổi hoặc bỏ liên kết phải xác nhận khi nháp trống. Không tự điền lượng đã nhận. Nháp không giữ chỗ. |
| R2 · Quyền | Chủ tiệm có nút nhận từ SC-09. Chủ tiệm và nhân viên đều chọn được đơn mở từ SC-10 qua API tối giản, không mở quyền đọc SC-09 cho nhân viên. Giữ quy tắc giá đang dùng. Nhân viên bị ẩn giá được nhập lượng, không được gửi giá. Chủ tiệm bổ sung giá. Khi đủ giá, quyền hoàn tất như nhập trực tiếp. Chỉ chủ tiệm hủy phiếu đã hoàn tất. |
| R3 · Đơn hợp lệ | Chỉ nhận đơn ordered/partial có đủ dữ liệu chốt V006, mỗi sản phẩm một dòng, NCC còn hoạt động. Đơn cũ thiếu dữ liệu chốt hoặc lượng cũ không khớp chứng từ chỉ xem tại SC-09, giải thích lý do. Không suy diễn số cũ, không tự chuyển sang nhập trực tiếp. |
| R4 · Quy đổi | Ghép theo ID sản phẩm. Cho phép nhiều quy cách đang dùng, nhiều lô, nhiều hạn trên các dòng khác nhau của cùng sản phẩm. Cộng theo đơn vị cơ sở. Hiển thị cả lượng lẻ, không làm tròn lên. Hàng ngoài đơn phải nhập riêng để không gán nhầm. |
| R5 · Chênh lệch | Giao thiếu được nhận một phần sau khi xem đối chiếu. Cho nhận vượt số đặt trên đơn còn mở nếu người nhận xác nhận rõ số thừa mới trong chuyến này. Cộng kho toàn bộ số thực nhận. Không bù thừa hàng này cho thiếu hàng khác. Đơn đã nhận đủ không nhận thêm. Hàng giao thêm sau khi đóng nhập riêng. |
| R6 · Chốt và hủy | Xem lại trước khi chốt. Nếu dòng, giá, lô, hạn, vị trí hay tiến độ đơn vừa thay đổi, phải xem lại. Hoàn tất hoặc hủy phải cập nhật phiếu nhập, lô, sổ kho, tồn và tiến độ đơn trong cùng giao dịch. Hủy hợp lệ tính lại từ các phiếu còn hiệu lực, có thể mở lại đơn đã đủ. |

Ngoài phạm vi gồm hủy phiếu đặt, đổi số đặt, trả hàng NCC, tự gửi tin, tự nhập phần thiếu, chia một lần nhập cho nhiều đơn, chuyển kho và sửa dữ liệu lịch sử. Không yêu cầu nghiệm thu lại toàn bộ module cũ.

## 2. Dữ liệu và cách tính độc lập

V001 đã có `goods_receipts.purchase_order_id`, `receipt_lines.base_qty` và `purchase_order_lines.received_qty` kiểu INT. V006 lưu hệ số đặt. **Đề xuất không thêm V007**. Với từng sản phẩm trên đơn hợp lệ, dùng số sau để đối chiếu.

- Đặt = lượng đặt × hệ số chốt. Đã nhận = tổng base_qty của đúng đơn, đúng sản phẩm, chỉ phiếu completed còn hiệu lực, mọi vị trí. Không cộng nháp, phiếu hủy, phiếu trực tiếp hoặc đơn khác cùng NCC.
- Chuyến này = tổng số cơ sở từng dòng nháp. Sau nhận = đã nhận + chuyến này. Thiếu = max(đặt − sau nhận, 0). Thừa = max(sau nhận − đặt, 0). Chỉ yêu cầu xác nhận thừa khi thừa tăng. Chi tiết phiếu đã hoàn tất hoặc đã hủy ghi riêng lượng của chứng từ và tiến độ hiện tại, không cộng lại chứng từ.
- Giữ received_qty là số đơn vị đặt nguyên đã nhận (phép chia lấy phần nguyên). API bổ sung receivedBaseQty và remainderBaseQty. Số cơ sở là căn cứ trạng thái. Lấy tổng bằng số nguyên 64 bit, từ chối vượt giới hạn lưu trữ trước khi ghi. Với dữ liệu thiếu snapshot, giữ cách đọc cũ và không giả lập số lẻ bằng 0.
- Không có lượng nào → ordered. Mọi mặt hàng đạt hoặc vượt đặt → received. Còn lại → partial. Đổi trạng thái không thay đổi dữ liệu gốc ADR-0009. Mọi thao tác ghi trên cùng đơn phải kiểm tra lại điều kiện sau khi khóa đơn, kể cả khi tác động các nháp khác nhau.

### Bộ mẫu cố định

Dùng SQL Server Testcontainers riêng, JWT thật với chủ tiệm, nhân viên hiện giá và ẩn giá. Ngày Việt Nam 13/12/2026, cảnh báo dưới 7 ngày. Mỗi ca dùng dữ liệu mới hoặc nêu rõ bước nối tiếp. Không lấy kết quả API đang xây làm expected.

- F1 · Đơn A của An. Cam #101 đặt 4 lốc × 6 = 24 lon, tồn đầu 3. Mì #103 đặt 2 thùng × 30 = 60 gói, tồn đầu 50, quản lý hạn. Kho sau nhận chuyến 1, kệ bán nhận chuyến 2. Tồn đầu ở kệ. Không có biến động khác.
- F2 · Đơn B cùng NCC và mặt hàng, đơn C của Bình, sản phẩm #105 cũng tên Cam nhưng khác ID, lốc 4 lon. Có đơn hủy, đơn đủ, đơn cũ không snapshot, NCC ngừng hoạt động và 26 đơn mở cùng NCC để thử lọc trang.
- F3 · Như F1, thay hạn mì bằng 12/12 hoặc 15/12. Tách riêng ca thiếu giá, thiếu hạn, quy cách ngừng dùng và vị trí bị khóa.
- F4 · Hai phiên cùng xem tiến độ F1. Có thêm ca đã bán 1 lon từ lô của chuyến 2 và ca chủ động gây lỗi SQL trong DB thử.

| Chứng từ | Dòng thực nhận | Tiền, giá vốn và lô | Kết quả độc lập |
|---|---|---|---|
| PN1 | Cam 2 lốc và 3 lon. Mì 1 thùng L1 hạn 01/03/2027 | 2 × 31.000 + 3 × 5.000 + 150.000 = 227.000 đồng. Vốn lần lượt 5.166,6667 / 5.000 / 5.000 đồng. 3 lô | Cam 15, còn 9. Mì 30, còn 30. partial. Tồn toàn tiệm 18 và 80 |
| PN2 sau PN1 | Cam 9 lon. Mì 10 gói L2 hạn 02/03 và 20 gói L3 hạn 03/03 năm 2027 | 9 × 5.000 + 30 × 5.000 = 195.000 đồng. 3 lô | Cam 24, mì 60. received. Tồn 27 và 110. Kho sau 15 và 30, kệ 12 và 80 |
| Sau khi cả hai đã hoàn tất, hủy PN1 | Đảo đúng ba dòng PN1 | 3 dòng sổ âm, không xóa sổ cũ | Chỉ còn PN2, cam 9, mì 30. partial. Tồn 12 và 80 |
| Hủy tiếp PN2 | Đảo PN2 | Thêm 3 dòng sổ âm | ordered. Tồn 3 và 50, đủ 6 dòng tăng và 6 dòng đảo |
| PN3 thay cho PN2 sau PN1 | Cam 11 lon, không giao mì | 55.000 đồng, 1 lô | Cam 26, thừa 2. Mì 30, thiếu 30. partial. Tồn 29 và 80 |

## 3. Hợp đồng API đề xuất

Dùng envelope hiện có. Đường dẫn dưới `/api/goods-receipts`. Kiểm tra quyền tại server cho cả truy vấn và ghi.

| Thao tác | Dữ liệu kỳ vọng |
|---|---|
| GET /open-orders?supplierId=10&page=1 | Đã đăng nhập. 25 đơn hợp lệ/trang theo createdAt rồi id giảm dần. Trả id, code, supplierId, supplierName, status, createdAt, lineCount và thông tin phân trang. Không trả ghi chú nội bộ, tin nhắn, giá, người lập, requestId. |
| POST tạo nháp | Thêm purchaseOrderId tùy chọn, có thể kèm dòng. Không truyền hoặc null là trực tiếp. Nếu gửi supplierId phải khớp. Trả 201 với mã đơn và liên kết. |
| PUT /{id}/order | Thân gồm purchaseOrderId bắt buộc, null để bỏ liên kết khi trống, giữ NCC hiện tại sau khi bỏ. PUT đầu phiếu cũ không được tự tháo liên kết hay đổi NCC của đơn. |
| GET /{id} và phản hồi sửa nháp | Thêm purchaseOrderId, purchaseOrderCode, reconciliation. Nhập trực tiếp trả null. Đối chiếu gồm trạng thái đơn, reviewVersion cho nháp và từng dòng theo thứ tự đặt với productId, tên, đơn vị, hệ số, orderedBaseQty, receivedBaseQty, receiptBaseQty, projectedBaseQty, shortageBaseQty, excessBaseQty. Luôn gồm cả hàng chưa quét. |
| POST /{id}/complete | Giữ confirmExpiryWarning. Nháp có đơn cần reviewVersion của lần xem lại và confirmOverage khi thừa tăng. Mã phiên bản do server kiểm chứng, bao phủ cả dòng nháp và tiến độ đơn, không lộ giá. 409 khi cũ hoặc thiếu xác nhận, mã lỗi phân biệt và đường tải lại. Không tự lặp POST sau timeout. |
| POST /{id}/cancel | Giữ lý do bắt buộc, quyền và kiểm tra lô hiện có. Trả 200 kèm trạng thái đơn sau đảo. |
| GET /api/purchase-orders/{id} và tra theo requestId | Vẫn chỉ chủ tiệm. Thêm lượng cơ sở đã nhận và số lẻ từng dòng bên cạnh receivedQty. Tin nhắn gốc không thay đổi. |

400 cho dữ liệu sai định dạng, số lượng sai, sai NCC hoặc hàng ngoài đơn. 401 thiếu phiên, 403 thiếu quyền, 404 không có ID, 409 xung đột trạng thái. Giá và cờ cảnh báo do server xác định. Không dùng số tổng, hệ số hay trạng thái do client tự gửi để cập nhật kho.

## 4. Ca nghiệp vụ, API và SQL

Với mỗi lỗi, so sánh dữ liệu trước và sau, gồm liên kết, dòng nháp, trạng thái, lượng nhận, lô, tồn và sổ. Không được có ghi dở. Với mỗi lần hoàn tất/hủy thành công, kiểm từng vị trí, từng lô và GET /api/stock/ledger-check trả mảng rỗng.

| ID | Thao tác | Kỳ vọng |
|---|---|---|
| A01 | Gọi các API mới không đăng nhập, token hết hạn | 401, không lộ đơn |
| A02 | Nhân viên đọc danh sách nhận rồi gọi API SC-09 và tra requestId | Chỉ danh sách tối giản trả 200, hai API chủ tiệm trả 403 |
| A03 | F2 lọc NCC, 26 đơn hợp lệ, trang 1/2/3, trùng giờ | 25/1/0 dòng, tổng 26, thứ tự ổn định, không lẫn NCC và đơn đóng |
| A04 | Trang 0, số lẻ, ID âm, ID đơn dương không tồn tại khi tạo | 400 cho tham số sai, 404 cho đơn không có |
| A05 | F1 tạo nháp từ A không truyền NCC, vị trí, dòng | 201, An, kho sau, không tự sinh dòng, thiếu 24 và 60. Nếu không có kho sau thì chọn kệ mặc định |
| A06 | Chọn A nhưng gửi NCC Bình ở POST hoặc PUT đầu phiếu | 400, không đổi liên kết hoặc NCC. Sửa ghi chú đúng NCC vẫn giữ đơn |
| A07 | Chọn, thay, bỏ liên kết nháp trống rồi thêm dòng và thử đổi | Nháp trống cập nhật đúng NCC, bỏ vẫn giữ NCC. Có dòng trả 409. Không thay đổi đơn |
| A08 | Gắn trực tiếp ID đơn đủ, hủy, thiếu snapshot, NCC ngừng hoặc dữ liệu nhận mâu thuẫn | 409, không tạo nháp. Đơn cũ vẫn xem được bởi chủ tiệm |
| A09 | Tạo kèm dòng hoặc thêm/sửa thành #105 cùng tên | 400, chỉ ghép theo ID. Nhập riêng #105 vẫn được |
| A10 | F1 thêm 2 lốc, 3 lon, sửa 3 thành 4 rồi xóa dòng lẻ, tải lại | Dự kiến 15 → 16 → 12. Thiếu cam 9 → 8 → 12, mì luôn thiếu 60. Đã nhận vẫn 0 |
| A11 | Xóa nháp và kiểm đơn. Tạo nháp mới, thử hoàn tất khi rỗng | Không còn nháp cũ, đơn ordered, 409 với nháp rỗng |
| A12 | Nhập 0, âm, lẻ, quá Int32 khi nhân, 500 và 501 dòng | 400 khi sai lượng hoặc quá 500. 500 dòng hợp lệ được đối chiếu, không tràn tổng |
| A13 | Đơn vị inactive, sản phẩm inactive, thiếu hạn. Khóa vị trí hoặc NCC sau khi lập | Sai dòng 400, điều kiện chốt không còn hợp lệ 409. Không tạo lô |
| A14 | Nhân viên ẩn giá gửi giá khi tạo, thêm hoặc sửa. Đọc danh sách, chi tiết, giá gần nhất | 403 khi gửi giá hoặc hỏi giá gần nhất. Các trường tiền, vốn trả null, đối chiếu và lỗi không lộ giá |
| A15 | Nhân viên ẩn giá tạo PN1 thiếu giá, hoàn tất, chủ bổ sung rồi nhân viên sửa lượng | 409 lúc thiếu. Sửa cùng đơn vị giữ giá, đổi đơn vị xóa giá. Nhân viên được xem giá nhập theo cấu hình vẫn nhập được |
| A16 | F3 hết hạn hoặc cận hạn, chưa và đã xác nhận | 409 khi chưa xác nhận. Có xác nhận và đủ điều kiện khác mới ghi kho |
| A17 | F1 chốt PN1 | Đúng bảng mẫu, 3 biến động tăng, cam receivedQty 2, remainderBaseQty 3, receivedBaseQty 15. Đơn vẫn chọn được |
| A18 | Hoàn tất PN2 sau PN1, đọc lại cả hai phiếu và đơn | Đúng lô, giá, vị trí, received. Không cộng lặp. Đơn biến mất khỏi danh sách nhận, còn trong SC-09 |
| A19 | F1 chốt PN3 thay PN2, thử không xác nhận rồi xác nhận | 409 rồi 200. Không cắt 2 lon thừa. Không lấy cam thừa trừ mì thiếu |
| A20 | Sau PN3 chỉ nhận 30 gói mì | Thừa cam không tăng, không cảnh báo lại. received, tồn 29 và 110 |
| A21 | Chuyến vừa tăng phần thừa vừa có cảnh báo hạn | Từng cờ riêng lẻ đều chưa đủ, cả hai cờ và phiên bản đúng mới chốt |
| A22 | F2 nhận đơn B và nhập trực tiếp cùng hàng, cùng NCC | Không cộng sang A. Nhập trực tiếp không yêu cầu reviewVersion và không cập nhật đơn nào |
| A23 | Nhân viên hủy, chủ hủy thiếu lý do, sửa hoặc xóa phiếu đã chốt | 403, 400 và 409 tương ứng |
| A24 | Hủy PN1 rồi PN2 như bảng mẫu, thử hủy lần hai | Đúng partial → ordered, chỉ đảo một lần mỗi phiếu. Lặp trả 409 |
| A25 | F4 bán một lon từ PN2 rồi hủy PN2 | 409, giữ nguyên các lô khác và tiến độ, không tạo dòng đảo nào |
| A26 | Hai phiên cùng hoàn tất một nháp, mất phản hồi rồi đọc lại | Một 200, một 409, chỉ một bộ lô và sổ. GET thấy completed |
| A27 | Hai nháp cùng dự kiến nhận 15 cam trên đơn A, đồng thời xác nhận | Một chốt, một 409 phiên bản cũ. Xem lại nháp còn lại thấy thừa 6, không tự xác nhận |
| A28 | Nháp khác đóng đơn trước, hoặc sửa lượng/giá/hạn ở tab khác khi đang xem lại | 409 dù đã đánh dấu xác nhận, không mất nháp. Đơn đã đóng không được chốt thêm. Vẫn cho xóa nháp sau khi xác nhận hoặc bỏ từng dòng để chọn lại đơn |
| A29 | Hủy PN1 đồng thời hoàn tất PN2 | Hoặc PN2 chốt trước, sau đảo chỉ còn PN2, hoặc PN1 đảo trước và PN2 nhận 409 cần xem lại. Không có trạng thái lai |
| A30 | F4 gây lỗi ghi tiến độ tại lúc chốt và lúc đảo, sau đó thử lại | Giao dịch lỗi rollback toàn bộ. Bỏ lỗi rồi thử lại chỉ một lần ghi thành công |
| A31 | Đổi tên NCC/hàng sau khi đặt, nhận rồi tra requestId và gửi lại yêu cầu đặt cũ | Trả cùng ID, trạng thái hiện hành, tin nhắn và tên chốt không đổi, không sinh phiếu mới |
| A32 | Chạy tích hợp trên V006 với quyền fomart_app, đối chiếu SQL độc lập | Đủ quyền đọc và ghi nghiệp vụ, không sửa snapshot. Tổng dòng completed đúng theo đơn và sản phẩm, không cần quyền quản trị |

## 5. Giao diện dự kiến

Tận dụng /nhap-hang, /nhap-hang/:id và /dat-hang/:id. Giữ bốn tab. Từ SC-09 chủ tiệm chọn **Nhận hàng** để mở bước chọn vị trí, chưa ghi cho tới khi bấm **Tạo nháp**. Từ SC-10 mặc định nhập trực tiếp, chọn **Theo phiếu đặt** để lọc theo NCC. Không cần quét đủ tất cả hàng mới được nhận.

```text
Phiếu nhập mới
[Nhập trực tiếp] [Theo phiếu đặt]
Nhà cung cấp   [An            v]
Đơn đang giao  [DH00000001    v]
Vị trí nhận    [Kho sau       v]
[Quay lại]          [Tạo nháp]

PN1 · Nháp              An
DH00000001 · Kho sau
[Quét mã] [Tìm mặt hàng]
Đối chiếu sau chuyến này
Cam · đặt 4 lốc × 6 = 24 lon
Đã nhận 0   Lần này 15   Thiếu 9 lon
Mì · đặt 2 thùng × 30 = 60 gói
Đã nhận 0   Lần này 30   Thiếu 30 gói
[Xem lại trước khi nhập]

PN3 · Xem lại sau PN1
Cam · 15 + 11 = 26 / 24 lon
Mì  · 30 +  0 = 30 / 60 gói
[ ] Tôi nhận thêm 2 lon Cam vượt số đặt
[Sửa lại]           [Hoàn tất]
```

Trên màn hình rộng dùng bảng với đơn vị ở mỗi dòng. Trên điện thoại ưu tiên số thiếu/thừa bằng chữ, có thể mở chi tiết từng lô. Hiện tiền chỉ khi được phép. Chưa chốt thì ghi rõ dự kiến. Sau chốt/hủy, tách lượng của chuyến khỏi tổng hiện tại.

| ID | Thao tác | Kỳ vọng |
|---|---|---|
| U01 | Chủ đi từ SC-09, nhân viên vào SC-10, đăng nhập lại từ liên kết | Quyền đúng, không tự tạo nháp khi mở hoặc tải lại, nhân viên không thấy menu đặt hàng |
| U02 | Tải chậm, rỗng, lỗi, đổi NCC nhanh và trang 2 | Có trạng thái tải, thử lại đúng lọc, không lẫn kết quả cũ, rỗng vẫn nhập trực tiếp được |
| U03 | Đổi hoặc bỏ đơn khi trống, hủy thao tác, thêm dòng | Hủy giữ lựa chọn. Sau thêm không đổi được. Đơn cũ ở SC-09 có lý do không nhận được |
| U04 | Quét lốc rồi lon, tìm hàng trùng tên, quét mã chưa có | Đúng quy cách và ID. Báo hàng ngoài đơn, không tự ghép. Luồng tạo nhanh nhập trực tiếp vẫn dùng được |
| U05 | Nhập PN1, sửa, xóa, xem lại, quay về và tải lại | Dòng đã lưu và phần lẻ đúng, không mất hàng chưa quét, không tự hoàn tất |
| U06 | Tách mì thành L2, L3, thiếu hạn, nhập hạn cận | Lỗi sát dòng và focus đúng. Giữ riêng từng lô, chỉ gộp khi đối chiếu |
| U07 | Nhân viên ẩn giá chuyển ca sang chủ và ngược lại | Không lộ giá qua cache, tổng, lỗi hoặc DOM. Hướng dẫn chủ bổ sung, giữ lượng và nháp |
| U08 | Giao thiếu rồi giao thừa, thêm cảnh báo hạn | Đọc rõ cả hai chênh lệch. Các xác nhận độc lập, không chọn sẵn, xóa xác nhận khi sửa |
| U09 | Bấm đôi, Enter liên tiếp, mất mạng trước hoặc sau commit | Khóa thao tác khi gửi. Tra lại đúng ID, không báo thành công giả, không tự chốt lại |
| U10 | Tab khác sửa nháp, chốt hoặc hủy | Báo thay đổi, tải lại đối chiếu và yêu cầu xem lại. Không áp cờ cũ hoặc ghi đè |
| U11 | Hoàn tất, hủy, tải lại danh sách nhập và SC-09 | Nhãn, lượng lẻ, danh sách đơn mở và số phiếu chưa nhận đồng bộ. Tin nhắn vẫn là số đặt ban đầu |
| U12 | 320/390/768/1024/1440 px, zoom 200%, tên dài, bàn phím ảo | Không tràn ngang trang, không che đơn vị, cảnh báo, dòng cuối hay nút xác nhận |
| U13 | Tab, Shift+Tab, Enter, Escape và trình đọc màn hình | Nhãn theo mặt hàng, đọc lỗi và thay đổi, focus quay đúng chỗ, không chỉ dựa vào màu |
| U14 | E2E F1 từ SC-09 nhận PN1, từ SC-10 nhận PN2, tải lại, hủy hai lượt | Khớp bảng mẫu qua UI, API và SQL, kiểm sổ sau từng bước |
| U15 | E2E nhân viên ẩn giá tạo nháp, chủ điền giá, nhận thừa và thử hủy lô đã bán | Đúng vai trò, cảnh báo, chặn hủy, không đổi tin nhắn hoặc cộng trùng |
| U16 | E2E tạo và hoàn tất phiếu trực tiếp bên cạnh A | Không bắt chọn đơn, đúng giá và tồn, tiến độ A giữ nguyên |

## 6. Sau khi duyệt

1. Khóa commit kế hoạch. Ghi quyết định vào spec và ADR. Nếu cần đổi quy tắc hoặc migration, trình lại trước phần phụ thuộc.
2. Commit riêng xUnit trong backend/FoMart.Tests và Vitest cùng kịch bản trình duyệt trong frontend/tests trước mã tính năng. Chạy RED với dữ liệu riêng. Tách lỗi môi trường, ca hồi quy đã đạt và lỗi hành vi thiếu.
3. Triển khai rồi chạy GREEN và hồi quy UC-03, nhập trực tiếp, hủy, lô và sổ kho. Ghi kết quả theo ID, commit, môi trường và phạm vi chưa chạy. Không tính build hoặc đọc mã thay cho UI/E2E.
4. Bàn giao PR triển khai riêng vào develop cho chủ dự án review và merge. Không chạy migration, seed hoặc thử giao dịch trên FoMart thật.
