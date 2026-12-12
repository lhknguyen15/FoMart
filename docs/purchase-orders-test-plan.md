# Lập phiếu đặt hàng nhà cung cấp · Kế hoạch kiểm thử

12/12/2026 · **Chờ chủ dự án duyệt PO-D1…D6, dữ liệu mẫu, kết quả kỳ vọng, API, giao diện và phạm vi V006.** Mọi ca trong tài liệu này chưa chạy.

Nền `develop` tại `c8c28ed`. [PR #37](https://github.com/lhknguyen15/FoMart/pull/37) đã merge phần gợi ý. Giữ [giới hạn nghiệm thu trước đó](order-suggestions-test-results.md). Phần này theo [UC-03 bước 3–5 và SC-09](spec.md), BR-02/03/09/10/12/17, NFR-08/10 và [luồng 13.2](module-workflows.md).

**Tiêu chí bàn giao.** Chủ tiệm kiểm tra, sửa, bỏ và thêm hàng, xác nhận một phiếu cho một nhà cung cấp (NCC), mở lại đúng phiếu và tự sao chép nội dung. Tạo phiếu không gửi tin, không tạo phiếu nhập, không giữ chỗ và không thay đổi tồn. Nhận từng phần, nhận đủ, thừa thiếu, đảo phiếu nhập và xử lý hủy phiếu đặt sẽ được chốt riêng cùng UC-04. Giữ luồng nhập trực tiếp.

## 1. Đề xuất cần duyệt

| Mã | Hành vi cần kiểm chứng |
|---|---|
| PO-D1 · Chọn hàng | Chỉ chủ tiệm. Từ danh sách gợi ý, chọn từng dòng, giữ lựa chọn khi đổi trang. Hiện số dòng đã chọn kể cả trang khác. Mỗi lần lập một phiếu cho một NCC đang hoạt động. Không chọn sẵn toàn bộ nhóm hay ngầm lấy dòng ở trang khác. Cho phép lập thủ công dù danh sách gợi ý rỗng. |
| PO-D2 · Sửa phiếu | Cho phép chọn NCC khác mặc định, kể cả hàng thiếu NCC. Nhắc khi khác mặc định, không tự đổi danh mục. Chỉ chọn sản phẩm active có đơn vị cơ sở active và đơn vị đặt active thuộc đúng sản phẩm. Mỗi sản phẩm một dòng để tránh nhập trùng ở nhiều quy cách. Chọn lại đưa focus đến dòng cũ. Đổi quy cách phải nhập lại số lượng, không tự đổi 4 lốc thành 4 thùng. |
| PO-D3 · Giới hạn | Đề xuất 1–100 dòng. Số lượng nguyên dương theo đơn vị đặt, cả số lượng và lượng quy đổi phải vừa Int32 như UnitConverter. Không dùng 0 để xóa. Có nút Bỏ dòng. Ghi chú nội bộ tùy chọn, trim, rỗng thành null, tối đa 500 đơn vị UTF-16. Hàng chưa cần đặt được thêm thủ công. Lượng gợi ý lớn hơn giới hạn phải sửa trước khi lưu, không cắt số. |
| PO-D4 · Chốt | Nháp chỉnh sửa trong phiên giao diện, chưa phát sinh chứng từ. Xem lại NCC, quy cách, lượng và cảnh báo phiếu ordered/partial còn mở cho cùng NCC trước khi xác nhận. Không tự trừ lượng đang đặt. Server kiểm lại danh mục và hệ số trong giao dịch. Tạo thẳng ordered, received_qty = 0. Không sửa hoặc xóa phiếu đã chốt. Lưu thay đổi danh mục sau đó không viết lại phiếu cũ. |
| PO-D5 · Chống đặt trùng | Một UUID requestId cho một ý định xác nhận. Gửi lại cùng người lập, khóa và dữ liệu đã chuẩn hóa trả đúng phiếu cũ. Khác dữ liệu hoặc người lập trả 409. Khi mất phản hồi, giữ khóa và nội dung đã gửi để tra cứu/thử lại, kể cả tải lại cùng tab. Không tự gửi lại khi mở trang. Khóa mới cho quyết định đặt mới rõ ràng. |
| PO-D6 · Xem và sao chép | Danh sách và chi tiết chỉ chủ tiệm. Tin nhắn văn bản thuần theo dữ liệu lúc đặt, đúng thứ tự xác nhận. Chỉ chép sau khi bấm. Nếu clipboard bị chặn thì chọn văn bản và chép thủ công. Không tự mở Zalo, không tự gửi. Không đưa ghi chú, tồn, số bán, giá, điện thoại hay thông tin người lập vào tin. |

### Trạng thái cần làm rõ trong UI

- Chuyển trang gợi ý, tải lại dữ liệu nền hoặc quay lại từ bước xem trước phải giữ các dòng đã chỉnh trong phiên. Khi đổi NCC phải xác nhận việc giữ các dòng cho NCC mới. Hủy thao tác thì khôi phục NCC cũ. Thoát nháp có thay đổi cần cảnh báo. Không cam kết lưu nháp thông thường qua lần tải lại.
- Riêng lần xác nhận chưa rõ kết quả, giữ requestId và payload trong sessionStorage theo ID người dùng. Xóa sau khi có kết quả chắc chắn hoặc đăng xuất/đổi tài khoản. Không lưu token trong bản nháp. Nếu không thể lưu tạm, cảnh báo trước khi gửi và hướng dẫn kiểm tra danh sách khi mất phản hồi. Không tạo khóa mới chỉ vì timeout hoặc GET tạm trả 404.
- Nếu dữ liệu bán/tồn đổi trong lúc soạn, lượng chủ tiệm nhập vẫn là lượng đặt. Nếu NCC, hàng, đơn vị ngừng dùng hoặc hệ số đã đổi thì từ chối toàn bộ và giữ nội dung cho người dùng đối chiếu. Trường hợp đã lưu phải giải quyết theo PO-D5 trước khi kiểm tra danh mục hiện tại.

## 2. Căn cứ dữ liệu và đề xuất V006

V001 có sẵn purchasing.purchase_orders, purchase_order_lines và goods_receipts.purchase_order_id. Mã DH do sequence sinh, V004 dùng NO CACHE. Không kiểm mã phải liên tục sau rollback. Khóa duy nhất hiện tại chỉ ngăn trùng bộ (phiếu, sản phẩm, đơn vị). ProductRepository đã xét PurchaseOrderLines khi khóa hệ số, nhưng trigger TR_product_units_lock_factor của V001 chỉ xét bán, nhập và biến động kho. api/client.ts có thể gửi lại sau 401, timeout 15 giây.

**Đề xuất một migration V006, chưa tạo hoặc áp dụng.** Cần bảo đảm nhiều máy gửi cùng yêu cầu không sinh hai phiếu và nội dung đã gửi không thay đổi khi đổi tên hàng. Chỉ khóa nút trên UI không giải quyết được hai tình huống này.

- Bảng bổ sung theo phiếu có FK/PK purchase_order_id, request_id UNIQUEIDENTIFIER duy nhất, tên NCC lúc đặt. Bảng theo dòng có FK/PK purchase_order_line_id, liên kết đúng phiếu, vị trí dòng duy nhất trong phiếu, tên hàng, tên đơn vị, tên đơn vị cơ sở và hệ số dương lúc đặt. Ràng buộc ngăn ghép dòng của phiếu khác. Không lưu bản sao token hoặc dữ liệu liên hệ. Quyền ứng dụng chỉ SELECT/INSERT trên hai bảng mới, kiểm cả quyền thừa kế từ schema.
- Bổ sung kiểm tra đơn vị đã đặt trong trigger khóa hệ số, giữ nguyên các nhánh bảo vệ cũ. Không sửa V001–V005. Giao dịch tạo đầu phiếu, toàn bộ dòng và dữ liệu chốt phải thành công hoặc rollback cùng nhau. Xử lý tranh chấp requestId bằng ràng buộc DB và đọc lại sau rollback. Không coi mọi lỗi unique là gửi lại thành công.
- So khớp yêu cầu với NCC, ghi chú đã chuẩn hóa và dãy (productId, unitId, factor, qty) theo thứ tự lưu. Dùng created_by xác định chủ yêu cầu. Không so thời gian, giá hay tên danh mục hiện tại.
- Phiếu cũ không có dữ liệu chốt vẫn xem được theo ID. Ghi rõ tên hiện hành, không tự dựng tin nhắn gốc, không backfill. Giữ received_qty và trạng thái cũ. Việc duyệt thiết kế V006 không đồng nghĩa chạy migration trên database người dùng.

## 3. Dữ liệu mẫu và kết quả tính độc lập

Dùng SQL Server Testcontainers riêng. T = 2026-12-12T05:00:00Z, hiển thị 12:00 12/12/2026. Chủ tiệm O, nhân viên S, NCC An (10), Bình (20) đang hoạt động, Cũ (30) đã ngừng. ID dưới đây là nhãn ví dụ, fixture đối chiếu ID thật.

| Hàng | NCC | Đơn vị cơ sở | Quy cách | Trạng thái đầu |
|---|---|---|---|---|
| 101 Nước cam | An | lon | 1012 lốc × 6, 1013 thùng × 24 | Tồn 3, đã bán 32 trong 14 ngày, gợi ý 3 lốc |
| 102 Sữa tươi | An | hộp | 1022 lốc × 6 | Tồn 2, bán 28, gợi ý 2 lốc |
| 103 Mì gà | Bình | gói | 1032 thùng × 30 | Tồn 50, ngưỡng 5, ngoài gợi ý |
| 104 Trà xanh | Thiếu | chai | 1041 chai × 1 | Tồn 1, bán 7, ngưỡng 3, gợi ý 3 chai |
| 105 Nước cam | Bình | lon | 1052 lốc × 4 | Trùng tên, khác ID và quy cách |

Đặt min_stock của 101 và 102 lần lượt 10 và 8, coverDays = 7. Tạo thêm biến thể danh mục inactive, incomplete, thiếu cơ sở, đơn vị ngừng dùng. Cô lập dữ liệu từng ca.

**F1.** Chọn 101 và 102 cho An. Đổi 101 thành 4 lốc, bỏ 102, thêm 103 thủ công dù NCC mặc định là Bình, xác nhận cảnh báo. Nhập ghi chú có khoảng trắng hai đầu. Kỳ vọng đúng một phiếu, hai dòng theo thứ tự 101 rồi 103, lượng đặt 4 lốc và 2 thùng, tương ứng 24 lon và 60 gói. Không cộng hai loại đơn vị thành một số tổng. Tồn 101/102/103/104 vẫn là 3/2/50/1. Gợi ý 101/102 vẫn là 3/2 lốc.

**F2.** Lập riêng phiếu Bình gồm 104 × 3 chai và 105 × 1 lốc. Kỳ vọng hai phiếu độc lập sau F1 và F2. Đơn vị 105 là lốc 4 lon, không lấy nhầm 6 lon của 101. Không đổi NCC mặc định của 103 hoặc 104.

**F3.** Dữ liệu 26 gợi ý của cùng NCC vắt qua hai trang. Chọn dòng thứ nhất, thứ 25 và 26. Sửa lượng dòng thứ nhất, tải lại dữ liệu, bỏ dòng 25. Phiếu chỉ có dòng 1 đã sửa và dòng 26.

**F4.** Đổi tên An, Nước cam và lốc sau F1, rồi ngừng dùng sản phẩm. Mở lại và thử gửi lại yêu cầu cũ. Cùng ID, mã, người lập, tên, hệ số và nội dung F1. Nếu phiếu đã nhận một phần, không đặt lại số nhận về 0.

## 4. Hợp đồng đề xuất

Dùng HTTPResponseData chuẩn, kiểm tra quyền trước khi đọc dữ liệu. Mọi đường dẫn dưới đây thuộc `/api/purchase-orders`. Giữ nguyên GET /suggestions đã merge.

### POST /api/purchase-orders

```json
{
  "requestId": "68c3e106-29a1-4672-bf7c-f74eb146c9a5",
  "supplierId": 10,
  "note": "  Gọi trước khi giao  ",
  "lines": [
    { "productId": 101, "unitId": 1012, "factor": 6, "qty": 4 },
    { "productId": 103, "unitId": 1032, "factor": 30, "qty": 2 }
  ]
}
```

factor là quy cách người dùng đã xem, server đối chiếu với DB. Server lấy người lập từ JWT, tự sinh mã, thời điểm UTC và trạng thái. Trả 201 cho lần đầu, 200 khi gửi lại giống hệt sau chuẩn hóa. Cả hai trả chi tiết. 400 cho đầu vào sai cấu trúc/giới hạn. 401 khi chưa đăng nhập, 403 khi không phải chủ tiệm. 404 cho tài nguyên không tồn tại. 409 cho xung đột dữ liệu, khóa hoặc quy cách. Lỗi dòng phải xác định được vị trí và trường cần sửa.

### Đọc lại

| GET | Kết quả |
|---|---|
| `?page=1&supplierId=10&status=ordered` | Bộ lọc tùy chọn. page mặc định 1, pageSize cố định 25, mới trước theo created_at rồi id giảm dần. Trả page, pageSize, totalCount, items. Mỗi dòng gồm id, code, supplierId, supplierName, status, createdAt, lineCount. Trang quá cuối trả 200, giữ tổng. |
| `/{id}` | Chi tiết gồm trường danh sách, createdBy, note, hasSnapshot, message và lines theo lineNo. Mỗi dòng có id, lineNo, productId, productName, unitId, unitName, baseUnitName, factor, qty, baseQty, receivedQty. |
| `/requests/{requestId}` | Tìm phiếu của người lập hiện tại để phục hồi sau mất phản hồi, trả cùng dạng chi tiết. Không có hoặc thuộc người khác trả 404. |

Tin F1 dưới đây dùng mã minh họa. So sánh với mã thật của phiếu, xuống dòng LF và không có xuống dòng ở cuối. Tên có CR/LF hoặc tab được thay bằng khoảng trắng trên một dòng. Hiện dưới dạng văn bản, không render HTML. Phiếu legacy hoặc cancelled trả message null. Không tự gửi cho NCC.

```text
Đặt hàng An – DH00000001
1. Nước cam – 4 lốc (6 lon/lốc)
2. Mì gà – 2 thùng (30 gói/thùng)
```

Với đơn vị cơ sở, dòng F2 là “1. Trà xanh – 3 chai”. Ghi chú lưu “Gọi trước khi giao”, không xuất hiện trong tin.

## 5. Ca kiểm thử backend, dữ liệu và đồng thời

| ID | Điều kiện / thao tác | Kỳ vọng |
|---|---|---|
| A01 | O tạo F1 | 201, DH + 8 chữ số, ordered, O, T UTC, ghi chú trim, 2 dòng đúng F1, receivedQty đều 0 |
| A02 | F2 sau F1 | Hai ID/mã khác nhau, đúng hai NCC, dòng và hệ số, danh mục không đổi |
| A03 | Cả bốn API không token hoặc token hết hạn | 401, không ghi, không lộ dữ liệu |
| A04 | S kể cả khi được xem giá nhập | 403 cho tạo, danh sách, chi tiết và tra request, không lộ phiếu |
| A05 | Thiếu, sai định dạng hoặc UUID rỗng | 400, không cấp phiếu |
| A06 | supplierId ≤ 0, không tồn tại, đã ngừng | Lần lượt 400, 404, 409 |
| A07 | lines null, rỗng, 1, 100, 101 dòng hợp lệ riêng biệt | 400, 400, 201, 201, 400 |
| A08 | Lặp 101 cùng đơn vị hoặc cả lốc và thùng | 400, xác định dòng trùng, không gộp âm thầm |
| A09 | 101 và 105 trùng tên nhưng khác ID | Tạo được, giữ quy cách 6 và 4 |
| A10 | Sản phẩm không có, inactive, incomplete | 404, 409, 409. Không có dòng lưu dở |
| A11 | Đơn vị không có, thuộc sản phẩm khác, ngừng dùng, cơ sở thiếu/ngừng | 404 cho ID không có, 409 cho bất nhất còn lại |
| A12 | factor 0 hoặc âm, sau đó factor 6 gửi khi DB đã đổi thành 12 | 400 cho không dương, 409 cho hệ số cũ, không tự đổi lượng |
| A13 | qty thiếu, 0, âm, phân số, vượt Int32 | 400, trả lỗi dòng và trường |
| A14 | 101 lốc × 6 với 357913941 và 357913942 lốc | 2147483646 hợp lệ, 2147483652 vượt Int32 trả 400 |
| A15 | Ghi chú trắng, 500, 501 ký tự ASCII sau trim | null, lưu đủ 500, 400 |
| A16 | Gửi kèm createdBy, createdAt, code, status, receivedQty giả trong F1 | Bỏ qua trường ngoài hợp đồng, 201 và dữ liệu lưu đúng A01 |
| A17 | So toàn bộ lô, tồn, moves, needs_count, phiếu nhập, gợi ý trước/sau F1 | Không đổi, ledger-check rỗng, không phát sinh phiếu nhập |
| A18 | Lỗi có kiểm soát khi lưu dòng thứ hai hoặc snapshot trong DB test | Rollback đầu, dòng và khóa. Gửi lại sau khi gỡ lỗi tạo đúng một phiếu |
| A19 | Gửi lại F1 cùng khóa, chỉ khác khoảng trắng đầu cuối note | 200, đúng ID/mã ban đầu, không thêm dòng hay snapshot |
| A20 | Cùng khóa đổi NCC, note, lượng, hệ số, thứ tự hoặc người lập | Từng biến thể 409, giữ phiếu cũ |
| A21 | 8 POST cùng khóa và payload đồng thời | 1 lần 201, 7 lần 200, cùng ID, DB có 1 phiếu và 2 dòng |
| A22 | Hai POST cùng khóa khác lượng đồng thời | Một 201, một 409, phiếu trọn vẹn của bên thắng |
| A23 | Khóa mới cùng nội dung khi có phiếu mở | Tạo được phiếu mới sau quyết định của chủ, không nhập chung hai phiếu |
| A24 | Tra request đã commit, chưa commit, không tồn tại, khác chủ | Chỉ thấy bản đã commit của chính chủ. Không lộ bản ghi dở |
| A25 | Chi tiết F1, ID không có, F4 đổi tên và retry | 200, 404, 200. Dữ liệu chốt và tin giữ nguyên, tiến độ nhận không bị reset |
| A26 | Tin F1, F2, tên chứa tab, CR/LF, dấu tiếng Việt và ký tự HTML | Khớp mẫu, một dòng mỗi mặt hàng, đúng Unicode, không lộ thông tin nội bộ |
| A27 | 26 phiếu cùng thời điểm, lọc NCC/trạng thái, trang 1/2/3 | ID giảm dần, 25 + 1 + 0 khi không lọc, tổng theo bộ lọc, không trùng |
| A28 | page 0, âm, phân số, chữ, vượt Int32, status lạ, supplierId âm | 400. Trang Int32.MaxValue hợp lệ trả rỗng, không tràn offset |
| A29 | Legacy đủ bốn trạng thái và phiếu cancelled có snapshot | Giữ nguyên dữ liệu cũ, legacy hasSnapshot false, message null cho legacy/cancelled |
| A30 | Đơn vị chỉ mới có phiếu đặt, chưa bán hay nhập. Đổi factor bằng Catalog và SQL | Catalog chặn và trigger SQL chặn, giữ logic bảo vệ bán/nhập/tồn hiện có |
| A31 | Hai giao dịch đổi quy cách/khóa NCC và đặt cùng lúc | Chốt trước thay đổi hợp lệ hoặc 409 nếu danh mục đổi trước. Không có snapshot lai |
| A32 | V006 trên DB mới và bản sao V005 có phiếu cũ, chạy lại bằng migrator | Không mất dữ liệu, không sửa checksum cũ, lần hai bỏ qua, FK/CHECK/unique hoạt động |
| A33 | Thử role fomart_app trên hai bảng mới và ghép dòng phiếu khác | SELECT/INSERT hợp lệ, UPDATE/DELETE bị từ chối, liên kết chéo bị chặn |
| A34 | Hồi quy gợi ý và nhập trực tiếp không chọn phiếu | GET /suggestions đúng ADR-0008, tạo/hoàn tất phiếu nhập bình thường, không đổi phiếu đặt |

## 6. Phác thảo và ca kiểm thử UI

Mở từ Gợi ý đặt hàng và danh sách Phiếu đặt. Đề xuất `/dat-hang`, `/dat-hang/tao`, `/dat-hang/:id`. Giữ bốn tab tác vụ. Dùng hệ thống Operate hiện có, font Be Vietnam Pro, số thẳng cột, trạng thái kèm chữ, vùng chạm chính tối thiểu 48 px. Không hiển thị thao tác nhận hàng khi chưa triển khai UC-04.

```text
Từ Gợi ý đặt hàng                   [Phiếu đặt] [Lập thủ công]
An
[x] Nước cam      Tồn 3 lon            Gợi ý 3 lốc
[x] Sữa tươi      Tồn 2 hộp            Gợi ý 2 lốc
Đã chọn 2 mặt hàng trên các trang                  [Lập phiếu]

Lập phiếu đặt hàng                                 [Quay lại]
Nhà cung cấp [An                 v]   [Xem 1 phiếu chưa nhận]
[Tìm sản phẩm để thêm                                      ]
Mặt hàng       Đơn vị đặt       Số lượng       Quy đổi
Nước cam       [Lốc × 6 v]      [ 4 ]          24 lon   [Bỏ]
Mì gà          [Thùng × 30 v]   [ 2 ]          60 gói   [Bỏ]
Mì gà thường nhập từ Bình. Phiếu này đặt từ An.
Ghi chú nội bộ [Gọi trước khi giao                         ]
2 mặt hàng                                         [Xem lại]

Điện thoại · bước xác nhận
Đặt hàng từ An
Nước cam               4 lốc
1 lốc = 6 lon         24 lon
Mì gà                 2 thùng
1 thùng = 30 gói      60 gói
Chưa gửi tin cho nhà cung cấp.
[Sửa lại]     [Xác nhận đặt hàng]

DH00000001             Đã đặt
An · 12:00 12/12/2026
[Đoạn tin đúng mẫu F1       ]
[Sao chép tin nhắn]
```

| ID | Tình huống | Tiêu chí đạt |
|---|---|---|
| U01 | Owner mở từ Tồn kho → Gợi ý hoặc danh sách | Vào đúng trang, giữ 4 tab, không trùng biểu tượng ở thanh bên thu gọn |
| U02 | Staff mở link trực tiếp, đổi owner sang staff khi đã có cache | Không thấy dữ liệu hay nháp, không gọi API phiếu, ẩn menu |
| U03 | Chưa đăng nhập mở chi tiết và danh sách có query | Đăng nhập owner quay lại đúng đường dẫn và bộ lọc |
| U04 | F3 chọn nhiều trang, Back/Forward và refetch | Số đã chọn đúng, giữ lượng chỉnh, không chọn ngầm trang khác |
| U05 | Gợi ý rỗng hoặc chưa cần đặt | Vẫn lập thủ công, không tự điền 0 |
| U06 | F1 sửa 3 thành 4 lốc, bỏ 102, thêm 103 | 24 lon, 60 gói, 2 dòng và cảnh báo NCC khác |
| U07 | F2 thiếu NCC, đổi NCC rồi hủy hoặc đồng ý | Chặn khi thiếu, khôi phục đúng khi hủy, giữ dòng khi đồng ý |
| U08 | Tìm tên trùng, chọn lại, tìm chậm trả sau truy vấn mới | Phân biệt ID/quy cách, focus dòng cũ, không thêm trùng, bỏ dữ liệu trễ |
| U09 | Đổi 4 lốc sang thùng × 24 | Xóa số cũ, yêu cầu nhập lại. Nhập 2 hiện 48 lon |
| U10 | Để trống, nhập 0, âm, lẻ, A14, gợi ý quá lớn | Báo lỗi bằng chữ sát ô, focus lỗi đầu, không gửi và không cắt số |
| U11 | 100 dòng, thêm dòng 101, ghi chú 501, xóa dòng cuối | Chặn đúng giới hạn, có đường sửa, không thể xác nhận rỗng |
| U12 | Nháp có sửa, rời trang rồi chọn ở lại, xem lại và quay về | Không mất dòng, không POST trước khi xác nhận |
| U13 | NCC có ordered/partial, xem lại | Cảnh báo và mở được danh sách liên quan, không tự trừ số đặt |
| U14 | Nhấn hai lần, Enter liên tiếp, token refresh | Khóa nút lúc gửi, một requestId xuyên suốt, chỉ một phiếu |
| U15 | Timeout sau commit, reload cùng tab và tra lại | Phục hồi đúng ID, không gửi thêm. Trường hợp chưa tìm thấy thì thử lại cùng khóa |
| U16 | Mất mạng, storage bị chặn, lỗi 400/404/409/500 | Phân biệt lỗi có thể sửa và chưa rõ kết quả, giữ dữ liệu, không báo thành công giả |
| U17 | F1 mở chi tiết, bấm sao chép rồi mở lại sau F4 | Clipboard khớp tin đã chốt, chỉ báo đã chép sau thành công, không tự gửi |
| U18 | Clipboard bị từ chối hoặc không hỗ trợ | Hiện ô chỉ đọc có thể chọn chữ, hướng dẫn chép thủ công, không báo đã chép |
| U19 | Lọc danh sách, tải chậm, lỗi, rỗng, quá trang, reload | URL và dữ liệu khớp, quay về trang 1 được, thử lại giữ lọc, không lẫn trạng thái |
| U20 | Xem legacy, cancelled, partial, received | Nhãn rõ, không chép khi message null, không cho sửa phiếu đã chốt. Nếu đã nhận một phần hoặc đủ mà còn tin thì ghi rõ đây là số đặt ban đầu, không phải số còn thiếu |
| U21 | 320/390/768/1024/1440 px, zoom 200%, tên dài, bàn phím ảo | Không tràn ngang trang, không che lỗi, cảnh báo, quy cách, nút và cuối danh sách |
| U22 | Tab, Shift+Tab, Enter, Escape và trình đọc màn hình | Nhãn ô có tên hàng, focus sau thêm/bỏ/đóng xác nhận hợp lý, đọc lỗi và trạng thái sao chép |
| U23 | E2E thật F1 từ gợi ý đến chi tiết rồi tải lại | Đúng DB/API/UI, giữ số đặt, tồn và sổ kho không đổi, mở lại tin giống hệt |
| U24 | E2E F2 và kiểm tra nhập trực tiếp | Hai NCC độc lập, không sửa mặc định, nhập trực tiếp vẫn chạy và không cập nhật phiếu đặt |

## 7. Sau khi duyệt

1. Khóa commit, ghi quyết định vào spec/ADR theo [workflow](dev-workflow.md). Không sửa expected để hợp thức hóa code.
2. Dùng backend/FoMart.Tests và frontend/tests hiện có. Commit riêng xUnit, Vitest và kịch bản E2E trước implementation. Dựng F1–F4 bằng dữ liệu riêng. Chứng minh red do hành vi còn thiếu, không tính lỗi setup hoặc thiếu migration làm bằng chứng red API.
3. Chạy test migration trên DB tạm từ V005, kiểm quyền thật bằng role ứng dụng. Kiểm SQL, API, thành phần giao diện, luồng thật, hồi quy, build và lint. Ghi riêng từng phạm vi chưa chạy, nhất là clipboard, thiết bị thật và trợ năng.
4. Bàn giao kết quả gắn commit, PR triển khai riêng để chủ dự án review và merge. Không chạy migration vào FoMart thật trong bước lập kế hoạch.
