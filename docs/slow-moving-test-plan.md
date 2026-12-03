# Kế hoạch kiểm thử trước triển khai: hàng tồn lâu

Ngày 03/12/2026. UC-10/SC-14; BR-01/02/03/08/09/12, quy ước ngày Việt Nam của Report.

**Trạng thái: người dùng duyệt qua yêu cầu “Tiếp theo” sau khi trình PR #28, ngày 03/12/2026.** Khóa SM-D1…D5/expected/wireframe tại `244f69e`; contract/test sẽ có commit riêng trước code. Bán chạy đã merge PR #27 vào develop `69e040d9d0a4631c9d9e743ff8a1f65e1428137b`. Merge không biến các case UI/E2E chưa chạy thành pass; giữ bằng chứng ở `best-sellers-test-results.md`.

## 1. Phạm vi

- Báo cáo chỉ đọc dành cho chủ tiệm: sản phẩm đang có tồn ròng dương toàn tiệm và không có lần bán đã thanh toán còn hiệu lực trong N ngày lịch Việt Nam, tính đến thời điểm đọc hôm nay.
- Chỉ module mới Hàng tồn lâu; không backfill test toàn bộ module cũ. Không gồm giá trị tồn/giá vốn, tổn thất, gợi ý/phiếu đặt hàng, xuất Excel hoặc tuổi của từng lô.
- Đây là độ lâu không phát sinh bán, **không phải tuổi hàng nằm kho**. Nhập hàng mới không xóa lịch sử bán; chuyển kho/kiểm kê/xuất hủy không được tính là bán.
- Dữ liệu khả thi trong schema hiện có: `inventory.stock` (qty theo lô/vị trí), `sales.sales` (paid_at/status), `sales.sale_lines.product_id`, sản phẩm/nhóm/đơn vị cơ sở. Tồn âm là hợp lệ BR-01; không suy lượng tồn từ lịch sử bán. Không sửa tay stock, entity scaffold hoặc migration cũ. Chưa dự kiến migration.

## 2. Các quyết định cần duyệt

| Mã | Đề xuất | Hệ quả cần chấp thuận |
| --- | --- | --- |
| SM-D1 | N nguyên 1…365, mặc định 30; preset 7/30/60/90. Lấy ngày hôm nay từ server Asia/Ho_Chi_Minh, chụp một thời điểm T. Cửa sổ từ 00:00 ngày hôm nay−(N−1) đến T, bao gồm T. Tìm lần bán cuối có `status=paid`, `paid_at <= T`, có dòng product_id tương ứng | N=30, hôm nay 03/12: cửa sổ 04/11…03/12 đến T. Bán cuối 03/11 có idleDays=30 và đủ điều kiện; bán 04/11 chưa đủ. Hôm nay là ngày đang diễn ra. Không nhận asOf/from/to để tránh mô tả tồn hiện tại như tồn lịch sử |
| SM-D2 | Chưa từng bán còn hiệu lực thì lastPaidAt/idleDays đều NULL, nhãn “Chưa từng bán”, vẫn đưa vào khi tồn dương, kể cả mới nhập hôm nay | Không gán 0 hoặc vô hạn, không tự suy tuổi tồn từ ngày tạo sản phẩm/nhận lô. UI nói rõ “Hàng chưa từng bán có thể là hàng mới; chưa xác định số ngày không bán”. Nếu muốn loại hàng mới, cần duyệt riêng mốc bắt đầu theo dõi trước khi code |
| SM-D3 | Tồn cơ sở = SUM BIGINT mọi dòng stock của sản phẩm trên mọi lô/vị trí, **cộng cả số âm**; chỉ giữ tổng >0. Giữ sản phẩm inactive; không cộng chéo đơn vị của các sản phẩm | +10 và −3 là 7; +2 và −5 thì loại. Có cờ `hasNegativeStock` nếu bất kỳ dòng stock âm, để chủ tiệm biết cần kiểm kê. Hạn dùng/loại lô không làm mất tồn. Không có filter vị trí ở v1 để tránh trộn lịch sử bán toàn tiệm với tồn từng vị trí |
| SM-D4 | Theo product_id, tên/nhóm/đơn vị cơ sở hiện tại. Xếp chưa từng bán trước (ID ASC), sau đó ngày bán cuối VN tăng dần, ID ASC khi cùng ngày. Phân trang page>=1, pageSize=25 hoặc50 (default25); trang vượt cuối trả [] | Không sort theo doanh thu/số tồn hoặc giờ trong cùng ngày. Summary toàn bộ tập đủ điều kiện, không thay theo trang; không đưa tổng qty khác đơn vị lên summary. Không thêm tìm kiếm/nhóm/trạng thái filter ở v1 |
| SM-D5 | Một snapshot dữ liệu nhất quán cho tồn, lần bán cuối, summary, totalCount và trang. Qty API chuỗi số nguyên, UI BigInt; thời điểm UTC Z, idleDays số nguyên theo ngày VN; totalCount/summary count số nguyên | Tránh join nhiều sale_lines với nhiều stock làm nhân số tồn, tránh summary khác trang khi có bán/hủy/nhập đồng thời. Không thay contract Report cũ; không trả giá vốn hoặc tiền |

**SM-D1…D5 đã duyệt**, giữ nguyên expected. Nếu thay yêu cầu sau khi khóa, phải trình lý do và được duyệt lại trước phần phụ thuộc.

## 3. Fixture F1 và expected độc lập

Đóng băng T = 03/12/2026 12:00 Việt Nam = `2026-12-03T05:00:00Z` trong test harness, không chỉnh giờ OS. N=30, cutoff = `2026-11-03T17:00:00Z` (04/11 00:00 VN). Hóa đơn paid nói dưới đây có dòng sản phẩm; mặc định đang active, đơn vị chai. ID cố định minh họa thứ tự; fixture thật phải giữ quan hệ ID tăng dần tương ứng.

| SP / ID | Stock cơ sở các dòng | Lần bán paid cuối giờ VN | Bổ sung | Có trong báo cáo? |
| --- | --- | --- | --- | --- |
| A/101 | +10 | Chưa từng | Tên “Nước mẫu” | Có, qty10, idleNULL |
| B/102 | +24 | 03/11 23:59:59.999 | Có nhiều dòng cùng hóa đơn, nhiều lô | Có, qty24, idle30 |
| C/103 | +5 | 04/11 00:00 | Đúng cutoff | Không |
| D/104 | +7 | 03/12 10:00 | Bán hôm nay | Không |
| E/105 | 0 | 04/10 | Hàng cũ hết tồn | Không |
| F/106 | −1 | Chưa từng | Tồn âm | Không |
| G/107 | +2, −5 | Chưa từng | Tổng −3 | Không |
| H/108 | +10, −3 | 01/11 10:00 | Hai vị trí, có dòng âm | Có, qty7, idle32, hasNegativeStock=true |
| I/109 | +2 | Chưa từng | Inactive, nhập mới hôm nay | Có, qty2, idleNULL theo SM-D2 |
| J/110 | +4 | 01/11 18:00 | Tên trùng A; cùng ngày H, khác giờ | Có, qty4, idle32; H trước J theo ID |
| K/111 | Không có dòng | Chưa từng | Mới tạo danh mục | Không |
| L/112 | +6 | 02/11 11:00 | Có pending_payment 30/11 | Có, qty6, idle31 |
| M/113 | +8 | 03/11 08:00 | Có sale 30/11 đã cancelled | Có, qty8, idle30 |
| P/114 | +1 | 03/11 06:00 | Có dòng doanh thu0, base_qty NULL; nhiều hóa đơn/lô | Có, qty1, idle30; sale vẫn tính dù qty/revenue không xác định mức bán |

Expected items thứ tự **A,I,H,J,L,B,M,P**. B/M/P cùng ngày, sort ID dù giờ của B muộn nhất. Summary: `productCount=8`, `neverSoldProductCount=2`, `negativeStockProductCount=1`; `totalCount=8`, page1/pageSize25 có8items, totalPages1. Không có summary qty. Hàng undeclared product_id NULL không liên kết vào bất kỳ SP nào.

Biến thể cố định N=31: cutoff03/11 00:00 VN, B/M/P bị loại; **A,I,H,J,L**, productCount5, never2, negative1. N=1: cửa sổ hôm nay; C được thêm, D vẫn loại; thứ tự **A,I,H,J,L,B,M,P,C**, productCount9.

Fixture biên riêng:

- Q: tất cả tổng tồn<=0 → summary0/items[]/totalCount0/totalPages0; page1 vẫn hợp lệ. Chỉ chưa từng bán tồn dương → tất cả idleNULL, có nhãn riêng.
- L: cùng sản phẩm hai dòng stock +2.000.000.000 → `baseQty="4000000000"`; không tràn int. Không sửa trực tiếp stock: tạo qua chứng từ/stock_moves fixture riêng theo BR-02, đối soát ledger.
- K: 26 SP đủ điều kiện chưa từng bán, ID tăng dần; page25 cho25 +1, pageSize50 cho26, page3 trả[], summary vẫn26. Không duplicate/skip/tie mở rộng.
- M: product baseunit có factor24 và sale dòng1thùng nhưng base_qtyNULL: lần bán vẫn có hiệu lực; stock thực tế đã đổi qua nghiệp vụ, không lấy qty sale để cộng/trừ lại tồn báo cáo.
- R: product đang tồn dương có sale gần đây đã hủy; lần bán cuối lùi về paid cũ hoặc NULL. Hủy thay điều kiện/lần bán cuối theo trạng thái hiện tại; không ghi một “lần bán” âm vào ngày hủy.

## 4. Contract đề xuất để kiểm thử

`GET /api/reports/slow-moving?days=30&page=1&pageSize=25`, chỉ owner, envelope HTTPResponseData hiện có. Missing lấy default; sai số/ngưỡng/page/pageSize trả400, anonymous401, staff403 kể cả staff_can_see_cost bật. Chỉ ba query thuộc contract; không mô tả query lạ là filter có hiệu lực.

Data dự kiến: `date` (ngày server VN), `days`, `windowFrom` (DateOnly), `updatedAt` (T UTC Z), `page`, `pageSize`, `totalCount`, `totalPages`, `summary`, `items`.

- Summary: `productCount`, `neverSoldProductCount`, `negativeStockProductCount` của toàn tập đủ điều kiện cùng snapshot.
- Item: `productId`, `name`, `categoryId` nullable, `categoryName` nullable, `baseUnitName`, `baseQty` chuỗi, `lastPaidAt` UTC Z nullable, `idleDays` nullable, `hasNegativeStock` bool. UI định dạng lần bán theo ngày/giờ VN, idleDays là chênh lệch ngày lịch, không lấy số giờ/24.
- Chụp T một lần, không lấy now mới cho từng phần. Dùng một statement snapshot hoặc transaction snapshot hợp lệ; không tải mọi sale/stock về service để join. Không thay cấu hình isolation của DB để né test.
- Không ghi stock_moves, không đụng stock/snapshot bán. Trang detail tồn kho/thẻ kho vẫn nguồn điều tra; báo cáo này không tạo nhiệm vụ kiểm kê tự động.

Contract cuối chỉ khóa sau khi duyệt; chưa thêm endpoint, DTO, route hoặc tự động hóa test.

## 5. Case API/backend (đều Not run)

| ID | Tình huống | Expected |
| --- | --- | --- |
| SM-01 | Anonymous | 401 envelope chuẩn |
| SM-02 | Staff cả khi cho xem vốn | 403; owner200 |
| SM-03 | F1/default | N30, thứ tự8SP và summary như mục3 |
| SM-04 | Cutoff chính xác | Cutoff−1ms đủ; đúng cutoff và +1ms loại |
| SM-05 | Múi giờ | UTC16:59:59.999/17:00 tạo hai ngày VN khác, idleDays theo ngày |
| SM-06 | N=1 và N31 | Expected9 và5SP như mục3 |
| SM-07 | N365, default | Biên hợp lệ; defaults30/page1/pageSize25 |
| SM-08 | Days0/−1/366/bad/1.5 | 400, không âm thầm clamp |
| SM-09 | Page0/−1/bad, pageSize0/26/bad | 400 |
| SM-10 | Chưa từng bán +hàng mới | A/I có, lastPaidAt/idleDaysNULL, không fake0 |
| SM-11 | Tồn ròng toàn tiệm | H=7, G loại; không chỉ cộng dòng dương |
| SM-12 | Hết/âm/không stock | E/F/K loại |
| SM-13 | Nhiều lot/vị trí/sale_lines | B/P mỗiSP1row, qty không nhân theo join |
| SM-14 | Inactive, trùng tên, đổi nhóm/unit | I không mất; ID riêng; metadata hiện tại |
| SM-15 | Pending/cancelled | L/M không reset lần paid cuối; chỉ sale paid hiện tại |
| SM-16 | Paid_at khác created_at | Tính paid_at; created_at gần đây không tác động |
| SM-17 | Cash/transfer | Đều tính nếu paid, transfer chờ không tính |
| SM-18 | Revenue0/base_qtyNULL | Vẫn là lần bán của product_id; không suy qty |
| SM-19 | Undeclared | Không reset thời gian SP khác qua tên snapshot |
| SM-20 | Không đủ SP / Qempty | Counts0/items[], page1hợp lệ,totalPages0 |
| SM-21 | Chỉ chưa từng bán | NULL và thứ tựID, summarynever=productCount |
| SM-22 | Kpagination | 25/1/0, size50=26, counts không đổi |
| SM-23 | Sort cùng ngày khác giờ | H/J và B/M/P theoID; không phụ doanh thu/qty/giờ |
| SM-24 | BIGINT L | Chính xác chuỗi4000000000; không intoverflow/Number |
| SM-25 | Nhập/chuyển/kiểm kê/xuất hủy | Tồn thay theo ledger, lastPaidAt không đổi; chuyển nội bộ không đổi net |
| SM-26 | Hủy sale gần nhất | R lùi paid cuối/NULL, có thể tái xuất hiện; report không ghi kho |
| SM-27 | Sale sau T do dữ liệu sai | Không dùng paid_at tương lai >T; không idleâm |
| SM-28 | Đọc không ghi | So sánh stock_moves/sales snapshots trước-sau; ledger sạch |
| SM-29 | Snapshot đồng thời | Barrier trước/sau commit nhập/bán/hủy: summary/count/page/qty/lastPaidAt khớp một trạng thái, không nửa cũ/mới |
| SM-30 | Ngày qua tháng/năm/nhuận | Nwindow/idleDays chính xác, date/updatedAtUTCZ và ngàyVN khớp clock |

SM-25/26 dùng API thật trong container; fixture SQL chỉ dựng lịch sử/case NULL/biên có nhãn. Khi fixture đụng kho phải qua stock_moves/chứng từ, không UPDATE stock. Expected viết tay, không gọi service để sinh oracle. Test harness cần clock điều khiển được, không dùng ngày test chạy để thay expected cố định.

## 6. Luồng frontend và wireframe đề xuất

Route `/bao-cao/ton-lau`, mục “Tồn lâu” trong sidebar owner và link từ trang báo cáo/Tổng quan; giữ4tab tác vụ mobile. Desktop dùng DataTable, mobile card theo hệ thống Operate hiện có. URL lưu days/page/pageSize, Back/Forward/reload đồng bộ; sửa days là draft tới submit/preset, thay days/pageSize resetpage1. Không hiển thị bộ lọc ngày lịch sử.

```text
Hàng tồn lâu                                      [Xem bán chạy]
Sản phẩm còn tồn, không có lần bán paid trong N ngày
[Số ngày không bán: 30] [Xem báo cáo]   [7] [30] [60] [90]
Tính đến 03/12/2026 12:00 VN · cửa sổ04/11…03/12 · [Làm mới]
8 sản phẩm          2 chưa từng bán          1 có dòng tồn âm
Hàng chưa từng bán có thể là hàng mới; chưa xác định số ngày không bán.
Tên / Nhóm / ID | Tồn cơ sở | Lần bán cuối | Số ngày không bán
A                10 chai     Chưa từng bán  —
I (ngừng bán)     2 chai      Chưa từng bán  —
H                7 chai      01/11/2026     32 · Có dòng tồn âm
…
[25 sản phẩm/trang] [Trước] Trang1/1 [Sau]
```

- Loading có phản hồi nhìn thấy và status cho assistive tech. Đổi filter không treo dữ liệu filter cũ dưới nhãn mới; response muộn không ghi đè. Refresh cùng filter giữ cache nhưng ghi rõ đang cập nhật/lần thành công trước.
- Error lần đầu và lỗi refresh có Thử lại; empty riêng. Deep link đến trang vượt cuối có nội dung riêng và nút về trang1; refresh làm giảm totalPages xuống dưới trang hiện tại thì tự về trang1 (kể cả tập kết quả rỗng), tránh mắc ở trang vô hiệu.
- Tên/nhóm dài wrap; qty không cắt/mất chữ số; NULL có nhãn riêng, không ghi “0 ngày”. Không dùng màu làm dấu hiệu duy nhất cho âm/unknown. Không có tổng qty hoặc giá vốn/tuổi lô.
- Label cho N, pageSize, nút điều hướng; focus ring, tab order, enter submit; cập nhật kết quả và đổi trang có announcement. Target đủ lớn theo DESIGN.md.

## 7. Case UI/E2E (đều Not run)

| ID | Thao tác | Expected |
| --- | --- | --- |
| SM-UI-01 | Staff menu +deep link | Không có mục; guard không request report; API403 độc lập |
| SM-UI-02 | Owner F1 | 8SP, summary8/2/1, đơn vị và thứ tự chuẩn |
| SM-UI-03 | Sửa N chưa submit | Draft đổi, URL/report giữ; Enter submit và resetpage1 |
| SM-UI-04 | Preset lặp +Back/Forward | Ngày/cửa sổ server, N/page/form đồng bộ; draft đúng |
| SM-UI-05 | URL days/page/pageSize sai | Alert; không request sai hoặc tự tạo số liệu; có đường sửa |
| SM-UI-06 | Loading/response cũ | Phản hồi rõ; old response không đè kết quảN mới |
| SM-UI-07 | Refresh | Nút disabled khi tải, cache có nhãn, updatedAt thay khi thành công |
| SM-UI-08 | Lỗi đầu /retry | Không fakezero; retry đúng filter |
| SM-UI-09 | Lỗi refresh | Giữ cache có nhãn, không báo đã cập nhật thành công |
| SM-UI-10 | Qempty và chỉnever | Phân biệt 0SP với chưa từng bán; NULL không hiển thị0ngày |
| SM-UI-11 | Tồn âm/inactive | Net dương đúng; nhãn âm/không chỉ màu; inactive không mất |
| SM-UI-12 | Kpagination/pageSize | 25/1, reset đúng, summary toàn tập, trang vượt cuối có đường về |
| SM-UI-13 | Refresh khi trang cuối co lại | Không mắc trang vô hiệu; về trang hợp lệ theo luồng đã chốt |
| SM-UI-14 | Login deep link/reload/history | Giữ days/page/pageSize và hiển thị đúng, không mất query |
| SM-UI-15 | Trùng tên/tên dài/nhómNULL | ID phân biệt, wrap, nhãn nhóm rỗng |
| SM-UI-16 | Qty4000000000 | BigInt chính xác, không dấu khoa học/Numberround |
| SM-UI-17 | 320/390/768/1024/1440 và zoom200% | Form/summary/bảng/card/pagination không mất nội dung ở mọi trạng thái đã chọn; ghi rõ viewport thực chạy |
| SM-UI-18 | Keyboard/screen reader | Label, focus, Enter, pagecontrols, status/alert; audit source không thay thực thi |
| SM-UI-19 | E2E APIthật→browser | Tạo SP đa đơn vị, nhập hàng chưa bán: có nhãnnever; bán qua API: refresh loại ởN30; hủy quaAPI: refresh xuất hiện lại, qty đúngledger. Đối chiếu với expected cố định, không coiAPI và UIhai fixture là một E2E |
| SM-UI-20 | Đường vào /hồi quy liên quan | Ownerlinks/menu hoạt động, staffẩn,4tabmobile; Revenue/GrossProfit/BestSellers/Auth/router không hỏng |

## 8. Cổng thực hiện và bằng chứng

1. Người dùng duyệt SM-D1…D5, F1/Q/L/K/M/R, contract/wireframe và các case. Chưa duyệt không code hoặc viết test thực thi.
2. Khóa commit kế hoạch; contract/test commit riêng trước implementation. API red vì hành vi thiếu, không lỗi container/fixture; component red có test discover. Không sửa expected để hợp thức code.
3. Implement tối thiểu, green toàn bộ và hồi quy trực tiếp liên quan. Không migration nếu schema hiện tại đáp ứng; cần đổi schema/contract phải trình quyết định trước.
4. Review UI bằng công cụ được phép; không chạy Playwright qua shell/CI để vượt rejection. Nếu target-window không chắc chắn, dừng UI, báo hạn chế; ghi Not run, không đổi thành pass vì merge/build/source review.
5. Ghi `docs/slow-moving-test-results.md` khi có thực thi; log/TRX tự sinh ignored, gắn commit/env và phân biệt API/component/CUA/E2E. Không dựng kết quả green trước chạy.
6. PR có trace yêu cầu→test→kết quả/giới hạn; người dùng tự merge. Cập nhật spec chỉ sau duyệt nghiệp vụ. Chưa hoàn tất mọi UI/E2E thì ghi rõ phần còn thiếu.

**Bằng chứng hiện tại:** chỉ đọc schema/spec/code liên quan và kiểm tra tính nhất quán expected; chưa chạy 30case API hay20case UI, chưa có red/green. Không thực thi API/build hoặc tác động DB cho nhánh tài liệu này.

