# Kế hoạch kiểm thử trước triển khai: Tỷ lệ ghi nhận

Ngày09/12/2026. UC-10/SC-14, UC-05/06/09; BR-07/08/09/11/13/19/21, spec mục6.5, ADR-0005/0006. **Chờ người dùng duyệt RR-D1…D5, expected, contract và wireframe.** Yêu cầu “Tiếp tục thực hiện” cho phép chuẩn bị bước kế tiếp; không tự coi các quyết định mới dưới đây đã được duyệt để code.

Base `develop` tại `3d0b3ce`: PR Tổn thất #33 đã merge; CI push sau merge success. Bằng chứng trước đó216/216 backend,103/103 frontend giữ nguyên, không phải số test của module này. Ngày09/12 đã áp dụng V005 thật vào database FoMart theo yêu cầu riêng của người dùng: V001…V004 được bỏ qua, không seed/backfill; checksum/bảng/PK/FK/3CHECK/quyền app đã xác minh. Bước lập kế hoạch này không truy cập hoặc thay đổi database.

## 1. Dữ liệu đã đọc và vấn đề cần quyết định

- Spec mục6.5: tỷ lệ = doanh thu đã ghi / (doanh thu đã ghi + doanh thu bán không ghi nhận). Phần không ghi nhận = lượng chênh lệch được gán unrecorded_sale × **giá bán lẻ hiện hành**.
- SaleService lưu total và paid_at; hàng chưa khai báo vẫn có doanh thu. Báo cáo doanh thu hiện có lấy sales.total của hóa đơn paid theo ngày nhận tiền, không theo ngày tạo và không lấy giá bán danh mục hiện tại để tính lại hóa đơn.
- CountLine.diff là số lượng cơ sở đã chốt khi gửi; stock_counts.approved_at là lúc duyệt. Không có ngày từng lượt bán không ghi nhận, nên không thể phân bổ ngược chính xác vào ngày bán hoặc nhân viên.
- Một count_line có thể có primary move và cặp cân bằng lô tổng0. Tỷ lệ này dùng diff âm đã duyệt, **không cộng các move âm**, không cần suy giá vốn hay phụ thuộc count_loss_snapshots.
- product_units có sale_price BIGINT không âm; đơn vị cơ sở factor1. Index bảo đảm tối đa một base unit; ứng dụng bảo đảm ít nhất một. Dữ liệu import/lịch sử thiếu base unit cần hiển thị thiếu giá bán thay vì bỏ mất dòng.
- Phạm vi v1 đề xuất: tổng toàn kỳ và từng ngày. Không thêm nhóm nhân viên/vị trí/sản phẩm vì ngày bán và người bán của phần không ghi nhận chưa biết; không mở rộng sang xếp hạng nhân viên, đặt hàng hoặc xuất Excel trong module này.

## 2. Năm quyết định cần duyệt

### RR-D1 — Hai nguồn và công thức

- R = SUM sales.total, mỗi hóa đơn một lần, chỉ status paid. Bao gồm cash/transfer đã nhận, hóa đơn0đ và hàng chưa khai báo; không phụ thuộc cost_total, lotcost hay product_id trên sale_lines. Pending/cancelled loại. Hủy sau thanh toán loại khỏi kỳ/ngày nhận tiền gốc như Revenue hiện có, không tạo doanh thu âm ở ngày hủy.
- U = SUM (−CAST(count_lines.diff AS BIGINT)) × giá bán đơn vị cơ sở hiện hành; chỉ count approved, diff<0 và reason unrecorded_sale. Mọi vị trí, sản phẩm inactive và base unit inactive vẫn tính; không nhân hệ số thùng/lốc lần nữa, không chọn đơn vị mặc định nhập hoặc giá rẻ nhất.
- Loại loss/unknown/other, diff0/dương, undelivered_sale/unrecorded_receipt, dòng chưa đếm/bỏ qua, count counting/submitted/cancelled, disposal/receipt/transfer/cancel moves. Không trừ undelivered_sale khỏi R hay U trong v1; đây không phải hủy hóa đơn và spec chưa quy định việc đó.
- D = R + U; tỷ lệ = R/D. Không cộng doanh thu ước tính vào endpoint Revenue/Overview, không tạo hóa đơn giả, không đổi tồn hay nguyên nhân đã duyệt. D mang nhãn “Tổng dùng để tính tỷ lệ”, không coi là doanh thu đã thu tiền.

### RR-D2 — Kỳ, thời điểm và quyền

- Chỉ owner; staff403 cả khi staff_can_see_cost=true. Bắt buộc from/to ngày VN, bao gồm hai đầu, from≤to≤hôm nay VN, tối đa366 ngày. UI mặc định đầu tháng đến hôm nay, có Hôm nay/7 ngày qua/Tháng này.
- R theo paid_at; U theo approved_at. Dòng ngày01 có thể ghép tiền nhận ngày01 với sai lệch được duyệt ngày01, **không khẳng định sai lệch đã xảy ra ngày01**. Không tự phân bổ theo created_at/submitted_at hoặc ngày kiểm trước.
- Chụp T một lần qua TimeProvider; paid_at/approved_at≤T, khoảng UTC [đầu from, đầu ngày sau to). updatedAt UTC có Z. T là cutoff sự kiện, không phải khả năng truy vấn database lịch sử “as of T”. Trạng thái và giá bán là trạng thái của snapshot đọc hiện tại.
- Trên dữ liệu nghiệp vụ hợp lệ không có timestamp tương lai, R phải khớp Revenue cùng kỳ. Endpoint cũ không sửa trong module này; fixture timestamp tương lai xác minh riêng cutoff của endpoint mới.
- Cảnh báo cố định: “Chỉ số ước tính từ hóa đơn đã nhận tiền và kiểm kê duyệt trong kỳ; không xác định ngày bán thực tế của phần chưa ghi nhận.” Không suy 100% là bằng chứng mọi lượt bán đã được ghi đủ.

### RR-D3 — Giá hiện hành, lịch sử và thiếu dữ liệu

- Tuân theo spec dùng base sale_price tại snapshot đọc, **không snapshot giá lúc duyệt và không thêm migration**. Đổi giá có thể đổi U/tỷ lệ của kỳ cũ; R vẫn lấy tổng hóa đơn gốc. UI nêu rõ “Ước tính theo giá bán lẻ hiện tại”. Nếu muốn cố định lịch sử theo giá lúc duyệt thì cần quyết định khác và đổi expected trước implementation.
- Base price0 là biết giá và U0 hợp lệ, không phải thiếu. Thiếu base unit: giữ dòng/count/product, knownUnrecordedRevenue chỉ cộng phần biết; unrecordedRevenue/estimatedTotalRevenue/rate=NULL, unpricedLineCount tăng. Không COALESCE giá thiếu thành0, không lấy giá vốn hoặc giá đơn vị khác thay thế.
- Legacy không có count_loss_snapshot vẫn tính từ diff + giá bán hiện tại, kể cả mixed moves do normalize. NULL giá vốn không làm thiếu giá bán. Không backfill count snapshots hay sửa chứng từ trong lúc đọc.
- Scope complete khi unpricedLineCount=0. Nếu thiếu giá, rateStatus=missing_price có ưu tiên hơn no_revenue. Complete nhưng D0: rate=NULL, rateStatus=no_revenue; không trả0% hoặc100%. Complete/D>0: available, R0→0%; U0/R>0→100%.
- Empty và có chứng từ0đ đều có D0/rateNULL nhưng phân biệt bằng paidCount/unrecordedLineCount. Chỉ biết phần U không đủ để công bố một “tỷ lệ phần đã biết” như thể là tỷ lệ đầy đủ.

### RR-D4 — Số lớn, làm tròn và counts

- Giá/qty nguyên nên R/U/D là số nguyên đồng, không round tiền từng dòng. Tổng và phép nhân phải vượt Int64, hỗ trợ fixture vượt cả .NET decimal; SQL aggregate DECIMAL(38,0) rồi truyền số nguyên dạng chuỗi, .NET BigInteger để tính/sum nếu cần. Không SUM BIGINT rồi mới cast, không qua long/double/JS Number. Giới hạn phép tổng SQL là38chữ số, đủ quy mô dự án; không hứa số nguyên vô hạn ở DB.
- API tiền là chuỗi chữ số; UI BigInt để định dạng. Tỷ lệ trả recordingRateBasisPoints là int nullable trong0…10000 (1đơn vị=0,01điểm phần trăm). Tính round-half-up của 10000×R/D bằng số nguyên; không làm tròn R/U hoặc phép chia trung gian. UI chỉ định dạng số nhỏ này thành `81,08%`, không tự tính lại từ tiền.
- R1/U31 →3,125%→3,13% (313); R19999/U1→99,995%→100,00% (10000). Đây là tỷ lệ đã làm tròn, không che số U khác0. Summary tính từ tổng tiền toàn kỳ, **không trung bình hoặc cộng tỷ lệ từng ngày**. Không có khoản bù tỷ lệ.
- paidCount đếm hóa đơn; unrecordedLineCount đếm dòng count, không đếm moves; countDocumentCount distinct count_id; unrecordedProductCount/unpricedProductCount distinct product_id theo scope. Không cộng productCount các ngày thành toàn kỳ. Không tổng lượng khác đơn vị trong summary/ngày; v1 không trả qty gộp.

### RR-D5 — Snapshot đọc, danh sách ngày và tương tác

- Một SQL statement trên RCSI cho hóa đơn, dòng kiểm kê, giá hiện tại và mọi scope. Aggregate R/U độc lập trước khi ghép; không join sales×count_lines gây nhân tiền/counts. Ngày không có nguồn nào vẫn trả0tiền/counts, rateNULL/no_revenue.
- API trả summary và đủ ngày tăng dần, tối đa366dòng; không paging/groupBy API ở v1. UI phân trang **31ngày/trang** giống Revenue; page chỉ ở URL và không nằm trong query key. Cả API totals và tỷ lệ không phụ thuộc trang đang xem.
- URL from/to/page; page nguyên1…2147483647. Invalid range/page chặn query, có hướng khôi phục. Page hợp lệ nhưng vượt cuối vẫn giữ summary và có “Về trang1”. Đổi khoảng/preset về1. Chuyển trang không gọi lại API. Refresh không tự đổi số trang vì tập ngày theo range không co theo số giao dịch.
- Ngày đang sửa là draft; chỉ submit/preset mới apply/query. URL/back/forward/login/reload giữ range/page đã áp dụng, không nhầm draft với dữ liệu đang xem. Query key from/to, AbortSignal và không dùng dữ liệu của range cũ dưới nhãn range mới.
- Khi refresh giữ cache cùng range phải ghi lần tải thành công gần nhất; updatedAt chỉ đổi khi thành công. Lỗi lần đầu không fake0; lỗi refetch giữ cache có nhãn và nút thử lại. UI loading/error/empty/zero/missing_price phân biệt bằng chữ, không chỉ màu.

## 3. Fixture F1 — oracle độc lập

T=2026-12-09T05:00:00Z; kỳ01–06/12/2026 VN. A/B/C/D là productID khác nhau; A và D trùng tên, D inactive. Base prices hiện tại: A2000, B3000, C thiếu base unit (fixture lịch sử hợp lệ theo constraint hiện có), D0; có thêm đơn vị lốc/thùng giá khác để bắt lỗi chọn nhầm. Không DROP/tắt constraints để dựng fixture.

| Hóa đơn paid | Ngày nhận tiền VN | total | Ghi chú |
| --- | --- | ---: | --- |
| S1 | 01/12 | 20000 | A10000 + hàng chưa khai báo10000; costNULL không loại doanh thu |
| S2 | 01/12 | 10000 | B, chuyển khoản đã nhận; created_at ngày trước |
| S3 | 02/12 | 15000 | A, giá hóa đơn lịch sử khác giá hiện tại |
| S4 | 03/12 | 1000 | D inactive, giá bán lúc bán khác base price0 hiện tại |
| S5 | 05/12 | 0 | Hóa đơn0đ vẫn paidCount1 |

| Dòng unrecorded_sale đã duyệt | Ngày duyệt VN | SP | −diff | Giá bán hiện tại | Ước tính |
| --- | --- | --- | ---: | ---: | ---: |
| C1a / phiếuα | 01/12 | A | 2 | 2000 | 4000 |
| C1b / phiếuα | 01/12 | B | 1 | 3000 | 3000 |
| C2 / phiếuβ | 02/12 | A | 1 | 2000 | 2000 |
| C3 / phiếuγ | 03/12 | C | 1 | thiếu | NULL |
| C4 / phiếuδ | 04/12 | D | 3 | 0 | 0 |
| C5 / phiếuε | 05/12 | B | 2 | 3000 | 6000 |

Các dòng count fixture có system_qty/count/moves_during tạo đúng diff, approved/submitted metadata đúng CHECK. Kho dựng qua chứng từ/stock_moves/trigger; không UPDATE stock/xóa sổ. C3 dùng product không có base unit ngay từ fixture SQL, không xóa unit đang được sale_lines/receipt_lines tham chiếu. Đây là thiếu dữ liệu lịch sử, không thay validation ProductService.

**Toàn kỳ F1:** recordedRevenue="46000", paidCount5; knownUnrecordedRevenue="15000", unrecordedRevenue=NULL, estimatedTotalRevenue=NULL, rate=NULL/statusmissing_price/isCompletefalse. 6dòng/5phiếu kiểm kê/4sản phẩm, unpricedLineCount1/unpricedProductCount1. Không lấy tỷ lệ46000/61000 khi U chưa đầy đủ.

| Ngày | R | Known U | U đầy đủ | D đầy đủ | Basis points / hiển thị | Paid / dòng KK / phiếu KK / SP / thiếu giá |
| --- | ---: | ---: | --- | --- | --- | --- |
| 01/12 | 30000 | 7000 | 7000 | 37000 | 8108 / 81,08% | 2 / 2 / 1 / 2 / 0 |
| 02/12 | 15000 | 2000 | 2000 | 17000 | 8824 / 88,24% | 1 / 1 / 1 / 1 / 0 |
| 03/12 | 1000 | 0 | NULL | NULL | NULL / Chưa đủ giá bán | 1 / 1 / 1 / 1 / 1 |
| 04/12 | 0 | 0 | 0 | 0 | NULL / Chưa có doanh thu để tính | 0 / 1 / 1 / 1 / 0 |
| 05/12 | 0 | 6000 | 6000 | 6000 | 0 / 0,00% | 1 / 1 / 1 / 1 / 0 |
| 06/12 | 0 | 0 | 0 | 0 | NULL / Chưa có doanh thu để tính | 0 / 0 / 0 / 0 / 0 |

productCount các ngày cộng6 nhưng toàn kỳ4. Không join khiến S1 bị lặp vì2sale_lines hay2count_lines của phiếuα. Tất cả tổng/counts/ngày thuộc cùng snapshot.

Loại khỏi F1: pending/cancelled sales; paid_at/approved_at ngoài kỳ hoặc>T; count lý do khác/diff0/dương/chưa đếm/chưa duyệt/hủy; disposal/receipt/transfer. Một phiếu tạo trong kỳ nhưng duyệt sau kỳ loại, tạo trước kỳ/duyệt trong kỳ tính. Legacy có/không V005 snapshot đều được dùng diff khi đủ điều kiện.

## 4. Fixture biên và expected

| Mã | Dữ liệu / hành động | Expected độc lập |
| --- | --- | --- |
| F1M | Thêm base unit C giá5000 trong fixture riêng | R46000/U20000/D66000, bp6970=69,70%, complete; ngày03 bp1667=16,67% |
| P | Từ F1M đổi base price A2000→2500 | R giữ46000, U21500/D67500/bp6815=68,15%; kỳ cũ thay đổi có giải thích |
| X | Từ F1M hủy S1 ở một ngày sau | Kỳ gốc R26000/U20000/D46000/bp5652=56,52%; ngày hủy không có doanh thu âm mới |
| N | Stock known+10/provisional−3, count6→diff−1 unrecorded_sale; moves−1/−3/+3, retail100 | U100, không400; costNULL/missing loss snapshot không ảnh hưởng. Diff0 normalize tương tự không tăng U |
| Q | R0/U0, không chứng từ | Tiền"0", complete, bpNULL/no_revenue, counts0; vẫn đủ ngày |
| Q0 | Base price0 hoặc paid invoice0 | Tiền0/rateNULL nhưng counts tương ứng khác0, không báo thiếu giá |
| Z | R100/U0; R0/U100; thiếu price với R100/knownU0 | Lần lượt bp10000, bp0, bpNULL/missing_price; không tự suy thiếu price thành0 |
| W | Ngày1 R1/U0, ngày2 R0/U3 | Summary R1/U3/D4/bp2500=25,00%; không lấy trung bình50% |
| H | R1/U31; R19999/U1; R1/U2 | bp313,10000,3333; hiển thị3,13%/100,00%/33,33%, giữ số U khác0 |
| L64 | Hai hóa đơn mỗi total9000000000000000000; count qty2000000000 × retail9999999999 | R"18000000000000000000", U"19999999998000000000", D"37999999998000000000", bp4737; không overflow BIGINT/float |
| Lwide | 5SP, mỗi qty2000000000 × retail9000000000000000000; R1 | U"90000000000000000000000000000" vượt .NET decimal; D"90000000000000000000000000001", bp0; vẫn có R1 |
| K | Khoảng32ngày hoặc366ngày kể cả ngày0 | API32/366ngày tăng; UI31+1 hoặc12trang (trang cuối25); tổng không đổi giữa trang |
| B | Biên VN00:00/ngày sau; ms trước/sau T; qua năm/ngày nhuận | Inclusive hai ngày, exclusive đầu ngày sau to; <=T tính, >T loại;366ngày hợp lệ/367trả400 |
| S | Transaction approve thật đang mở; transaction đổi giá/hủy sale | Trước commit tuple cũ; sau commit tuple mới. Đọc đồng thời chỉ được tuple cũ hoặc mới hợp lệ, không R/U/count/rate trộn snapshot |

Tiền test vượt giới hạn từng invoice được dựng bằng nhiều hóa đơn hợp lệ, không nới schema BIGINT. Lwide kiểm arithmetic query mới, không đổi invoice.total hoặc MoneyRules của module cũ. Với API write chạy giờ thật, fixture pin timestamp trong DB test hoặc dùng khoảng ngày động riêng cho barrier; không đổi OS clock hay production để làm test pass.

## 5. Contract API đề xuất

`GET /api/reports/recording-rate?from=2026-12-01&to=2026-12-06`.

- Envelope HTTPResponseData hiện có; 401/403/400/200, message tiếng Việt. Request bắt buộc hai DateOnly, không tự sửa input sai. Không groupBy/page/pageSize API trong v1.
- Response: from,to,updatedAt; summary:RecordingRateTotals; days:[{date,totals:RecordingRateTotals}], đủ mọi ngày tăng dần.
- Totals: recordedRevenue:string, knownUnrecordedRevenue:string, unrecordedRevenue:string|null, estimatedTotalRevenue:string|null, recordingRateBasisPoints:int|null, rateStatus:available|no_revenue|missing_price, isComplete:bool, paidCount:int, unrecordedLineCount:int, countDocumentCount:int, unrecordedProductCount:int, unpricedLineCount:int, unpricedProductCount:int.
- Scope isComplete không đồng nghĩa có tỷ lệ: D0 complete vẫn rateNULL/no_revenue. Unknown U làm D/rateNULL dù R đã biết. Days của scope complete vẫn được tính rate ngay cả summary thiếu price ở ngày khác.
- Không trả cost, lượng gộp khác đơn vị, nhóm nhân viên/vị trí hoặc danh sách chứng từ mới. UI liên kết tới Báo cáo doanh thu và Kiểm kê hiện có; không hứa tự mở được danh sách product thiếu base trong v1.
- Dùng area Report, DTO/Service/Repository hiện có; pure arithmetic có thể nằm Domain/Rules. Không sửa scaffold, migration hay contract các report cũ. Sau duyệt mới khóa tên DTO/file/helper và implementation.

### Case API — tất cả Not run

| ID | Kịch bản | Expected |
| --- | --- | --- |
| RR-01 | Anonymous | 401 envelope |
| RR-02 | Staff cost flag0/1; owner | 403/403/200 |
| RR-03 | F1 summary thiếu base | R46000/knownU15000/fullNULL,counts đúng, không tỷ lệ giả |
| RR-04 | F1 days đầy đủ | 6ngày, bp8108/8824/NULL/NULL/0/NULL, ngày0 có mặt |
| RR-05 | F1M hoàn thiện giá | Summary6970,03/12=1667; tiền/counts không nhân join |
| RR-06 | Tiền mặt/chuyển khoản đã nhận/pending/cancelled | Chỉ paid, S1 nhiều dòng vẫn một invoice |
| RR-07 | Hàng chưa khai báo/costNULL/đơn vị nhiều hệ số | R lấy sales.total snapshot, không rơi revenue hoặc định giá lại |
| RR-08 | Chỉ diff âm reason unrecorded_sale | Mọi reason khác/diff0/dương/chưa đếm loại |
| RR-09 | Counting/submitted/cancelled | Chưa ghi nhận; chỉ sau approved commit |
| RR-10 | Normalize và legacy N | U retail×absdiff, không cộng mọi move âm/không cần loss snapshot |
| RR-11 | Chọn giá base factor1 | Không lấy giá thùng/lốc/defaultPurchase/lotcost |
| RR-12 | P đổi giá và giá hóa đơn | U kỳ cũ đổi, R snapshot giữ; danh mục current/inactive vẫn tính |
| RR-13 | Thiếu base vs base price0 | Missing làm NULL/partial;0 là biết, counters khác |
| RR-14 | Q/Q0 empty và activity0đ | No_revenue/NULL, tiền0; counts phân biệt; đủ ngày |
| RR-15 | Z chỉ R hoặc chỉ U | 10000/0; missing price không giả10000 |
| RR-16 | W summary trọng số | 2500 thay5000; không cộng/average tỷ lệ |
| RR-17 | H half-up/round lên100 | 313/10000/3333, không chia float |
| RR-18 | L64 | Chuỗi exact vượtInt64 cho cả R/U/D |
| RR-19 | Lwide | Chuỗi exact vượt .NET decimal, không500/overflow |
| RR-20 | Cùng phiếu nhiều dòng/nhiều vị trí, SP lặp nhiều ngày | Document/line/product distinct đúng scope, không tổng qty khác đơn vị |
| RR-21 | Ngày duyệt vs ngày tạo/gửi; ngày nhận vs tạo sale | RR-D2; không phân bổ ngược sai lệch |
| RR-22 | B mốc ngày VN/qua năm/nhuận/366/367 | Ngày đầu/cuối/UTC inclusive đúng |
| RR-23 | T đọc một lần, timestamp<=T/>T, updatedAt Z | Cutoff cả hai nguồn, không query tương lai |
| RR-24 | Required/datebad/from>to/future/empty | 400 envelope; không dùng mặc định backend |
| RR-25 | X hủy sau paid; hủy pending | R kỳ gốc giảm đúng; không ảnh hưởng U/không tạo âm ngày hủy |
| RR-26 | Duyệt count qua API thật | Trước duyệt U0, sau duyệt diffâm×giá; snapshot/moves vẫn đúng/ledger sạch |
| RR-27 | Sale cash/transfer/confirm/retry qua API | Tiền đúng thời điểm, confirm lặp không nhân R; Revenue tương thích dữ liệu bình thường |
| RR-28 | Read-only audit | Report không sửa sales/lines/counts/moves/stock/prices/loss snapshots |
| RR-29 | K32/366 ngày và source aggregate | Đủ ngày/sum tiền, count global, bounded≤366; không tải từng ledger move |
| RR-30 | S barrier/concurrency | Một snapshot đồng nhất summary/days/prices/R/U/counts/rate; old hoặc new, không hỗn hợp |

## 6. Luồng UI và wireframe đề xuất

Surface `/bao-cao/ty-le-ghi-nhan`, chủ tiệm lúc xem báo cáo, mode Operate. Kế thừa PRODUCT/DESIGN, Tailwind tokens, Be Vietnam Pro, Phosphor/DataTable, không thay identity hoặc DataTable dùng chung. Impeccable context/launcher không chạy theo CLAUDE; đây là brief chờ duyệt, chưa UI render hoặc direction contract implementation. Khi implement mới critique→audit→polish và review độc lập theo skill.

Việc chính: chọn kỳ, hiểu tỷ lệ ước tính và hai nguồn tiền, nhận biết thiếu giá, xem ngày nào cần kiểm tra. Không dùng đồng hồ/donut hay màu xanh100% để khẳng định ghi nhận đủ. Một nút chính Xem báo cáo; các preset/refresh/pager là phụ.

```text
Tỷ lệ ghi nhận                          [Doanh thu] [Kiểm kê]
Ước tính từ hóa đơn và kiểm kê duyệt trong kỳ.

[Từ ngày] [Đến ngày] [Xem báo cáo]
Ngày đã chọn dd/mm/yyyy; tối đa366ngày, giờ Việt Nam
[Hôm nay] [7 ngày qua] [Tháng này]
Đang xem …        Cập nhật …        [Làm mới]

Tỷ lệ ghi nhận ước tính: Chưa đủ giá bán / 69,70%
R / (R + U), tính từ toàn kỳ, không trung bình theo ngày
[Doanh thu đã ghi:46.000đ]
[Bán không ghi nhận ước tính: Chưa xác định đầy đủ /20.000đ]
[Phần ước tính đã định giá:15.000đ] (chỉ khi thiếu giá)
1 dòng kiểm kê thiếu giá bán ·5 hóa đơn ·5 phiếu kiểm kê
Giá bán hiện tại: đổi giá có thể đổi ước tính kỳ cũ.
Ngày bán thực tế của phần chưa ghi nhận không xác định.

Từng ngày: Ngày | R | U ước tính | Tỷ lệ | HĐ / Phiếu KK | Lưu ý
01/12 |30.000đ|7.000đ|81,08%|2/1|…
… ngày thiếu giá ghi rõ, ngày0 không biến thành100%
[Trước] Trang1/N [Sau]     31ngày/trang
[Cách tính và phạm vi dữ liệu] (mở rộng)
```

Điện thoại: form xếp dọc, nút≥48px; summary đọc trước danh sách, từng ngày thành thẻ. Desktop≥1024: bảng có caption/cột tiền căn phải; cho phép tiền dài/warning wrap, kiểm CSS nowrap của DataTable. Giá trị và nhãn phải đọc được ở320/390/768/1024/1440×844 và zoom200%, ghi chính xác vùng đã kiểm, không suy mọi tổ hợp đều pass.

Ngày input native có preview dd/mm/yyyy; label/error aria-describedby, focus-visible, status khi tải/thành công và alert khi lỗi. Chỉ page hiện tại render31ngày, điều khiển bàn phím không mất focus khi query đổi trạng thái. Summary/daily phản ánh cùng applied range. Tránh duplicate status đọc nhiều lần; tiền BigInt không khoa học, basis points định dạng2số thập phân vi-VN. Navigation owner-only, vẫn4tab tác vụ mobile, từ Tổng quan/menu/báo cáo hiện có có đường vào phù hợp.

### Case UI/component/CUA/E2E — tất cả Not run

| ID | Kịch bản | Expected |
| --- | --- | --- |
| RR-UI-01 | Owner/staff/deep link/menu | Guard không fetch staff, server403 riêng; owner thấy link |
| RR-UI-02 | F1 thiếu giá | R46000/knownU15000, full/rateNULL và1dòng thiếu; không tính75,41% từ riêng phần biết hoặc100% giả |
| RR-UI-03 | F1M hoàn thiện | 69,70% toàn kỳ; ngày01/02/03=81,08/88,24/16,67; không average |
| RR-UI-04 | Draft/submit/preset | Draft không query; nhãn applied range; apply vềpage1 |
| RR-UI-05 | Invalid range/page URL/form | Chặn fetch sai, lỗi tại field/URL, khôi phục rõ; pageoverflow không coercion |
| RR-UI-06 | Loading/late response | Range mới không mang số cũ dưới nhãn mới; AbortSignal/key đúng |
| RR-UI-07 | Refresh cache/timestamp | Disable hợp lý/nhãn cũ/updatedAt chỉ thành công |
| RR-UI-08 | First error/retry | Không fake0, retry đúng range |
| RR-UI-09 | Refetch error | Giữ cache có nhãn lỗi và retry, không báo cập nhật thành công |
| RR-UI-10 | Q/Q0/Z | No_revenue/missing_price/0%/100% phân biệt bằng chữ và counts |
| RR-UI-11 | Hiện hành và hai loại ngày | Copy rõ P làm đổi kỳ cũ; không khẳng định ngày/người bán sai lệch; U0 không chứng minh ghi đủ |
| RR-UI-12 | K31+1/366 ngày | Phân trang client, đổi page không fetch; summary giữ, ngày0 không biến mất |
| RR-UI-13 | Page vượt cuối/range đổi/refresh | Giữ summary+về1; đổi range về1; refresh cùng range không co trang theo giao dịch |
| RR-UI-14 | URL/login/reload/back/forward | Giữ from/to/page/applied form, không dùng draft bỏ dở |
| RR-UI-15 | H/W | Half-up3,13 và100,00 giữ U khác0; summary25% không50%; không tính tỷ lệ bằng JS moneyNumber |
| RR-UI-16 | L64/Lwide/chuỗi tiền dài | Định dạng exact BigInt, không khoa học/tràn ô; counts không bị mất |
| RR-UI-17 | Responsive vàzoom | 320/390/768/1024/1440×844,200%: header/form/summary/table-card/pager đọc được |
| RR-UI-18 | Keyboard/screen reader thật | Label/error/focus/loading/result/status/no_revenue/missing_price; không suy pass từ component |
| RR-UI-19 | API→browser cùng DB test | R100/U0→duyệt count1×100→50%; đổi retail200→33,33%; hủy sale→0%; UI refresh khớp từng bước, ledger sạch |
| RR-UI-20 | Navigation/hồi quy liên quan | Owner link,4tabmobile; Report/Auth/router/Count/Sales/Catalog không hỏng; không backfill module cũ |

E2E dựng receipt/stock qua API/fixture trên database riêng, API thật và UI cùng proxy; timestamp fixture hợp lệ với ngày test, không ghép mock component với API khác database thành E2E. Không thao tác database người dùng. CUA chỉ dùng công cụ được phép và đúng cửa sổ; dừng nếu ảnh/AX không khớp. Screen reader/điện thoại thật hoặc case chưa chạy phải ghi Not run.

## 7. Cổng duyệt và bàn giao

1. Người dùng duyệt RR-D1…D5/F1/F1M/P/X/N/Q/Z/W/H/L64/Lwide/K/B/S, contract và wireframe, nhất là giá hiện hành, hai mốc ngày, missing price/D0 và chỉ tổng+từng ngày v1.
2. Khóa commit được duyệt, chốt contract/ADR nếu cần; viết và commit test riêng trước code. Red phải là thiếu hành vi, không lỗi Docker/compile/setup SQL; expected không sửa để khớp implementation. Chưa có duyệt thì chỉ tài liệu, không test thực thi/endpoint/UI/DDL.
3. Implement để đạt oracle: arithmetic số nguyên, một snapshot query, service/controller rồi UI. Không sửa nghiệp vụ/contract Revenue/Count/Sales/Catalog ngoài hồi quy trực tiếp được duyệt. Không migration mới hoặc dữ liệu người dùng trong scope đề xuất.
4. Green/hồi quy, CUA/E2E/keyboard/screen reader có bằng chứng; tạo recording-rate-test-results.md khi thực thi, mapping/log/TRX/commit/env và giới hạn. Build/component/CI/merge không thay nghiệm thu UI. Dashboard online chưa cập nhật vì thiếu ArtifactData.
5. Commit/push/PR để người dùng review/merge. Sau module này mới đến gợi ý đặt hàng/phiếu đặt hàng; hoàn tất module mới trước khi quay lại backfill module cũ.

**Bằng chứng bước lập kế hoạch:** đọc spec/schema/ADR/Report/Count và UI hiện có; kiểm số học fixture độc lập bằng số nguyên lớn. 30case API/20case UI là kế hoạch, không phải50testpass. Không chạy test/module mới, không sửa spec thành quyết định đã chốt, không DDL hoặc dữ liệu ở bước này.
