# Kế hoạch kiểm thử trước triển khai: Giá trị tồn kho

Ngày 09/12/2026. UC-10/SC-14; BR-01/02/06/07/08/11, tồn theo lô/vị trí và quy ước ngày Việt Nam.

**Đã duyệt để thực hiện:** người dùng xác nhận “Hãy thực hiện” ngày 09/12/2026, áp dụng IV-D1…D5, fixture/expected, contract và wireframe tại phiên bản `72810e3`. Khóa contract mục 4; schema hiện tại đủ, không migration. Các mục “đề xuất/chưa duyệt/Not run” bên dưới giữ làm lịch sử kế hoạch trước code; kết quả thực thi ghi riêng trong `inventory-value-test-results.md`. PR #28 và #29 đã merge vào develop, lần lượt `f47a068` và `d487318`; CI push/PR của head Hàng tồn lâu `424e26e` đều success. Merge không thay các case browser chưa chạy thành pass; giữ nguyên `slow-moving-test-results.md`.

## 1. Phạm vi và dữ liệu

- Chủ tiệm xem giá trị tồn **hiện tại theo giá vốn từng lô**, theo sản phẩm, vị trí hoặc nhóm hàng. Đây không phải doanh thu, giá bán dự kiến, tuổi lô, tồn lịch sử hoặc báo cáo tổn thất.
- Nguồn: `inventory.stock.qty`, `inventory.lots.unit_cost` (DECIMAL14,4 theo đơn vị cơ sở), danh mục sản phẩm/nhóm/đơn vị cơ sở/vị trí. Không lấy giá nhập gần nhất, giá bán, factor hiện tại hoặc cost_total của sale để định giá tồn.
- Chỉ đọc; không sửa tồn/giá vốn/sổ kho, không tạo kiểm kê. Không Excel, filter vị trí/nhóm, tìm kiếm hay drill-down lô mới ở v1. Không backfill module cũ; chỉ hồi quy trực tiếp liên quan. Chưa dự kiến migration.

## 2. Quyết định cần duyệt

| Mã | Đề xuất | Hệ quả cần duyệt |
| --- | --- | --- |
| IV-D1 | Lấy **mọi dòng stock có qty khác 0**, có dấu, mọi lô/vị trí; giá trị chính xác của dòng biết vốn = qty × unit_cost của lô | Không clamp tồn âm hoặc chỉ lấy tồn dương. Giữ cả sản phẩm tổng qty=0 nhưng các lô/vị trí vẫn còn số dư khác0. Giữ inactive và lô hết hạn; không coi hết hạn là giá trị0. Báo cáo là vị thế tồn theo sổ, cần cảnh báo dòng tồn âm |
| IV-D2 | Bất kỳ dòng stock khác0 có unit_costNULL khiến `value` đầy đủ của phạm vi đó NULL, `isComplete=false`; `knownValue` chỉ cộng các dòng biết vốn. Giá vốn0 là đã biết | Không điềnNULL thành0, không lấy giá bán/giá nhập mới để bù. Hai dòng chưa biết +2 và−2 vẫn thiếu vốn dù tổng qty chưa biết=0. Hiện số dòng/SP chưa biết vốn; không suy cận trên/dưới từ phần biết khi có tồn âm |
| IV-D3 | Cộng decimal chính xác trong từng phạm vi rồi làm tròn một lần về đồng, MidpointAwayFromZero, cùng quy ước MoneyRules/lãi gộp. Với mỗi cách nhóm trả `knownValueAdjustment = summary.knownValue − SUM(knownValue của toàn bộ nhóm)` | Tổng các số nhóm đã làm tròn có thể lệch summary. Adjustment thuộc **toàn bộ tập nhóm**, không chỉ trang đang xem; không phân bổ tùy ý vào một hàng. Khi đầy đủ thì value=knownValue; khi thiếu vẫn NULL dù phần biết hoặc netqty bằng0 |
| IV-D4 | Ba cách xem `product` (mặc định), `location`, `category`; metadata hiện tại, giữ inactive. Phân trang page>=1, pageSize25/50 (default25). Product/location ID ASC; category “Chưa phân nhóm” trước rồi categoryID ASC | Không sort theo value/qty hoặc tên trùng. Product row có net baseQty/đơn vị; location/category **không có tổng qty khác đơn vị**. ProductCount là distinct trong mỗi phạm vi, không cộng các nhóm để suy count toàn tiệm. Summary không đổi theo trang/cách xem; adjustment không đổi theo trang nhưng được tính riêng cho mỗi cách nhóm |
| IV-D5 | Một snapshot DB cho stock/giá vốn/metadata/summary/nhóm/trang. Tiền sau làm tròn và qty trả chuỗi số nguyên; UI BigInt, không Number/parseInt. Chụp một T UTC Z, date theo VN, không có from/to/asOf | Không giả định tồn/giá vốn lịch sử. Không join sales/stock_moves làm nhân stock. Không đổi contract API Report cũ. Ngưỡng chuỗi lớn kiểm tra độc lập; không bỏ dấu âm hoặc chuyển sang dạng khoa học |

Các đề xuất **chưa thành nghiệp vụ đã chốt trong spec**. Muốn chỉ định giá phần tồn dương hoặc loại hàng mới/hết hạn cần sửa quyết định và expected trước khi khóa test.

## 3. Fixture F1 và expected tính tay

T cố định `2026-12-09T05:00:00Z` = 09/12/2026 12:00 Việt Nam. Vị trí Kệ (ID1), Kho (ID2); nhóm Đồ uống (ID10), Thực phẩm (ID20), nhómNULL. ProductID tăng theo A,B,C,D,E,F,G,H. Mỗi dòng là một cặp lot/location riêng, trừ A-L1 là cùng lô ở hai vị trí.

| SP / Nhóm | Lô / Vị trí | Qty cơ sở | Unit cost | Giá trị biết chính xác |
| --- | --- | ---: | ---: | ---: |
| A / Đồ uống | L1 / Kệ | 3 | 1000.2500 | 3000.7500 |
| A / Đồ uống | L1 / Kho | 2 | 1000.2500 | 2000.5000 |
| A / Đồ uống | L2 / Kho | 1 | 1200.5000 | 1200.5000 |
| B / Thực phẩm | L3 provisional / Kệ | −2 | NULL | Chưa biết |
| B / Thực phẩm | L4 / Kho | 5 | 500.0000 | 2500.0000 |
| C / Chưa phân nhóm | L5 / Kệ | 4 | 0.0000 | 0.0000 |
| D inactive / Thực phẩm | L6 / Kệ | −1 | 2000.0000 | −2000.0000 |
| E / Đồ uống | L7 / Kệ | 2 | 100.0000 | 200.0000 |
| E / Đồ uống | L8 provisional / Kho | −2 | NULL | Chưa biết |
| H / Thực phẩm | L9 provisional / Kệ | 2 | NULL | Chưa biết |
| H / Thực phẩm | L9 provisional / Kho | −2 | NULL | Chưa biết |

F chỉ có danh mục, không stock; G có stockqty0 ở lô biết vốn999999: cả hai không tạo item/row/count. A/E đặt trùng tên để chứng minh tách ID. D ngừng bán vẫn hiện; gắn hạn dùng quá hạn cho lô biết vốn để kiểm tra không tự giảm giá trị.

**Summary toàn tiệm:** stockRowCount11, productCount6 (A,B,C,D,E,H), unknownStockRowCount4, unknownProductCount3 (B,E,H), negativeStockRowCount4 (B,D,E,H). Known exact=6901.7500 → `knownValue="6902"`; `isComplete=false`, `value=NULL`. Không có summaryqty.

| Product | Net baseQty | KnownValue đã làm tròn | Value đầy đủ |
| --- | ---: | ---: | --- |
| A | 6 | 6202 | 6202 |
| B | 3 | 2500 | NULL |
| C | 4 | 0 | 0 |
| D | −1 | −2000 | −2000 |
| E | 0 | 200 | NULL |
| H | 0 | 0 | NULL |

Product items thứ tự A,B,C,D,E,H; totalCount6/totalPages1. E/H không bị loại bởi netqty0; H không biến thành value0. Qty theo đơn vị cơ sở từng SP (không tổng chai/kg/hộp).

| Cách nhóm | Nhóm | Known exact → knownValue | Unknown rows / products | Stock rows / productCount |
| --- | --- | --- | --- | --- |
| location | Kệ | 1200.7500 →1201 | 2 /2 (B,H) | 6 /6 |
| location | Kho | 5701.0000 →5701 | 2 /2 (E,H) | 5 /4 |
| category | Chưa phân nhóm | 0.0000 →0 | 0 /0 | 1 /1 |
| category | Đồ uống | 6401.7500 →6402 | 1 /1 (E) | 5 /2 |
| category | Thực phẩm | 500.0000 →500 | 3 /2 (B,H) | 5 /3 |

Location items Kệ,Kho; category items Chưa phân nhóm,Đồ uống,Thực phẩm. Cả hai location chưa đầy đủ; category chưa phân nhóm đầy đủ/value0, hai nhóm có tên thiếu vốn/valueNULL. F1 adjustment cả ba cách nhóm bằng"0". Tổng productCount location=10 không bằng distinct toàn tiệm6, không cộng nhóm để tạo summary.

### Fixture biên

- **R+**: ba SP độc lập, mỗi SPqty1 ×cost0.5000, ở ba vị trí/ba nhóm riêng. Summary exact1.5000→knownValue/value"2"; từng nhóm"1", tổng3, adjustment"-1" cho cả ba cách xem. **R−** qty−1 ở từng dòng: summary−1.5000→"-2", nhóm"-1", tổng−3, adjustment"1". UI dấu âm đúng; JSON dùng ASCII `-`.
- **R-view**: ba SP của R+ cùng một vị trí/nhóm. Summary vẫn"2"; product adjustment"-1", location/category adjustment"0" vì chỉ có một nhóm trị giá"2". Adjustment có thể khác theo cách nhóm, không thay theo trang.
- **Q**: không có stock khác0 → summarycounts0, knownValue/value"0", isComplete=true, items[], totalCount0,totalPages0, adjustment"0". Chỉ có unknown khác0 → knownValue"0" nhưng valueNULL, khác Q.
- **L**: một SP có hai lot, mỗi lotqty2.000.000.000/cost2251799.8137 và một lotqty1/cost1.0000. Exact/knownValue/value="9007199254800001", baseQty="4000000001"; không tràn int hoặc mất đồng cuối khi format. Giá vốn từng lot vẫn nằm trong DECIMAL14,4.
- **L64**: một dòng qty2.000.000.000 ×cost9999999999.9999 → giá trị"19999999999999800000", vượt Int64 nhưng nằm trong decimal. Cần helper làm tròn decimal rồi xuất chuỗi trực tiếp, không ép tổng tiền sang long/double; mở rộng tại MoneyRules để giữ một nguồn quy tắc làm tròn và giữ nguyên hàm ToDong/contract cũ.
- **K**: 26 SP biết vốn, mỗi qty1/cost1, cùng một vị trí/nhóm. Product paging25/1/0 ở page1/2/3, size50 trả26. SummaryknownValue/value26, productCount26, adjustment0 ở mọi trang. Chuyển sang location/category có1item, page reset1, summary không đổi.
- **M**: đổi tên/chuyển nhóm/giá bán/factor đơn vị bán hiện tại không viết lại lot.unit_cost hoặc net baseQty. Product/nhóm hiện tại đổi theo quyết định; số tiền toàn tiệm giữ nguyên. Không thay hệ số trái BR-12 khi đã có giao dịch.
- **S**: nhiều sale_lines/stock_moves/receipt_lines tham chiếu cùng lot không nhân số dòng tồn. Nhập/sale/cancel/count/disposal thực qua API thay số dư đúng ledger; transfer nội bộ cùng lô đổi nhóm location nhưng không đổi summary/product/category.

Fixture kho phải tạo qua chứng từ +stock_moves, không UPDATE stock, xóa sổ hoặc tắt constraint. Trường hợp provisional dương ở một vị trí/âm ở vị trí khác là dữ liệu biên cố ý, có nhãn; không mặc định production receipt tạo unknowncost. Chuyển kho chưa có API hiện tại thì dựng transfer/lines/cặp moves có transaction, ghi rõ chỉ kiểm tra variant dữ liệu.

## 4. Contract đề xuất

`GET /api/reports/inventory-value?groupBy=product&page=1&pageSize=25`, chỉ owner. Missing dùng default; groupBy chỉ product/location/category; page>=1, pageSize25/50. Invalid400, anonymous401, staff403 kể cả staff_can_see_cost=true. Envelope hiện có; không nhận from/to/asOf làm bộ lọc có hiệu lực.

Data: `date`, `updatedAt` (T UTCZ), `groupBy`, `page`, `pageSize`, `totalCount`, `totalPages`, `summary`, `knownValueAdjustment` (chuỗi), `items`.

Totals (cho summary và mỗi item): `stockRowCount`, `productCount`, `unknownStockRowCount`, `unknownProductCount`, `negativeStockRowCount`, `isComplete`, `knownValue` (chuỗi), `value` (chuỗi hoặcNULL). Counts chỉ xét stockqty khác0.

Item: `kind`=product/location/category/uncategorized, `id` nullable chỉ cho uncategorized, `name`, `baseQty`/`baseUnitName` (chỉ product, nhóm khácNULL), `totals`. Product name có ID; nhómNULL dùng kinduncategorized, không gộp với vị trí/nhóm có tên “Chưa phân nhóm”. Trang vượt cuối trảitems[] nhưng summary/adjustment còn đúng toàn tập. Adjustment tính trên **mọi nhóm**, không chỉ trang.

Decimal tính chính xác trong DB/backend; chỉ round sau cộng, không qua double/float. JSON không đưa số tiền/qty thành Number. Rounding có thể làm−0.4 thành"0", không xuất"-0". Không thay contract report cũ. Contract/schema cuối chỉ khóa sau duyệt; chưa thêm endpoint/DTO/route ở bước này.

## 5. Case API/backend – tất cả Not run

| ID | Tình huống | Expected |
| --- | --- | --- |
| IV-01 | Anonymous | 401 envelope chuẩn |
| IV-02 | Staff cả khi cho xem vốn | 403; owner200 |
| IV-03 | F1 mặc định product | Summary6902/NULL,6SP, thứ tự/netqty/knownValue như mục3 |
| IV-04 | F1 location | Kệ1201/Kho5701, summary không đổi, counts distinct đúng |
| IV-05 | F1 category | Uncat0/Đồ uống6402/Thực phẩm500, thứ tự và NULL đúng |
| IV-06 | Stockqty0/không stock | F/G không tạo item/count/value |
| IV-07 | Tồn âm biết vốn | Dqty−1/value−2000, không clamp/abs |
| IV-08 | Product netqty0 | E/H vẫn hiện; unknown không mất khi qty bù0 |
| IV-09 | Vốn0 thật và vốnNULL | Cvalue0/complete; Hknown0 nhưng valueNULL/incomplete |
| IV-10 | Known+unknown trộn cùng SP | Bknown2500/valueNULL, không bù cost từ lô khác |
| IV-11 | Nhiều lot/location | Aqty6/value6202, cùng lot ở2vị trí không nhân bản |
| IV-12 | Nhiều chứng từ tham chiếu lot | S không nhân stock/cost theo số sale/moves |
| IV-13 | R+ nửa đồng | Tổng2, nhóm1+1+1, adjustment−1; không round từng dòng trước cộng |
| IV-14 | R− nửa đồng và−0 | Tổng−2, nhóm−1−1−1, adjustment+1, không"-0" |
| IV-15 | Metadata/inactive/expiry | Giữ D và lô hết hạn; current names/groups; tổng không đổi bởi đổi tên |
| IV-16 | Giá bán/giá nhập mới | Không thay giá vốn lot cũ hoặc lấy saleprice thay unitcost |
| IV-17 | L/L64 số lớn | Chính xác tiền9007199254800001/qty4000000001 và19999999999999800000 vượtInt64 dạng chuỗi |
| IV-18 | Qempty | value0/known0/complete/count0/items[]/pages0/adjustment0 |
| IV-19 | Chỉ unknown | known0/valueNULL/incomplete; không coi empty hoặc0vốn |
| IV-20 | Invalid groupBy | Sai chuỗi/rỗng tường minh trả400; missing mặc địnhproduct |
| IV-21 | Invalid paging | page0/−1/bad/overflow, size0/26/bad →400 |
| IV-22 | Kpagination | 25/1/0, size50=26; summary/adjustment không đổi theo trang |
| IV-23 | Đổi cách xem | Không đổi summary/T cùng clock; group totals/totalCount riêng; R-view adjustment product−1 nhưng location/category0 |
| IV-24 | Count distinct phạm vi | F1 sumlocationproductCount10 nhưng global6; unknown distinct3 |
| IV-25 | Receipt/count/disposal | API thật thay qty/value đúng nguồn lot, ledger sạch |
| IV-26 | Sale/cancel | Trừ/hoàn lô thực tế, value đổi rồi phục hồi; không tính doanh thu vào tồn |
| IV-27 | Transfer | Đổi valuation theo location, global/product/category giữ nguyên |
| IV-28 | Read-only | Audit stock/moves/lots/cost/sale snapshots trước-sau không đổi |
| IV-29 | Snapshot concurrent | Barrier trước/sau commit đổi tồn: summary/items/adjustment/count cùng một trạng thái |
| IV-30 | Clock/UTC/rounding precision | ChụpT1lần, UTCZ/dateVN qua biên ngày; decimal4chữsố không floatloss |

Expected độc lập, không gọi service báo cáo để tạo oracle. API test dùng SQL Server Testcontainers và clock thay trong test host, không chỉnh OS hoặc thêm tùy chọn đổi giờ production. Fixture ghi kho qua chứng từ/moves; mỗi case cô lập dữ liệu.

## 6. Luồng và wireframe frontend đề xuất

Route `/bao-cao/gia-tri-ton`, menuowner và link trong Report/Tổng quan; mobile giữ4tab tác vụ. URLgroupBy/page/pageSize, reload/history/login giữquery. Đổi view/pageSize về1; refresh làm giảm sốtrang thì về1. Dùng DataTable/card cùng DESIGN, không thêm thư việnUI.

```text
Giá trị tồn kho                                    [Xem tồn lâu]
Giá vốn các lô hiện còn số dư, kể cả tồn âm · [Làm mới]
Cập nhật 12:00 09/12/2026 (VN)
Giá trị đầy đủ: Chưa xác định đầy đủ
Phần đã biết vốn: 6.902đ       3 sản phẩm /4 dòng chưa biết vốn
Cảnh báo:4 dòng tồn âm; giá trị có thể âm. Không phải giá bán dự kiến.
[Xem theo: Sản phẩm | Vị trí | Nhóm hàng]
Sản phẩm /ID | Tồn cơ sở | Phần biết vốn | Giá trị đầy đủ | Lưu ý
A             6 chai       6.202đ          6.202đ
B             3 chai       2.500đ          Chưa đủ vốn     Có dòng âm
…
Bù làm tròn toàn bộ nhóm: 0đ (không phải riêng trang này)
[25/trang] [Trước] Trang1/1 [Sau]
```

Với location/category, thay cột tồn bằng sốSP distinct, không hiện tổng qty; giữ label phân biệt knownValue với fullvalue. Summary/rounding của toàn tập, không gắn nhãn tổng trang. Chưa biết không hiện0đ. Empty khác unknown-only; sốâm rõ dấu, không chỉ dùng màu. Nhãn thời điểm không cho người dùng tưởng tồn lịch sử.

## 7. Case UI/E2E – tất cả Not run

| ID | Thao tác | Expected |
| --- | --- | --- |
| IV-UI-01 | Staff menu/deep link | Ẩn menu, guard khôngrequest; API403 riêng |
| IV-UI-02 | Owner F1product |6SP, summaryknown6902/fullNULL, đúng qty/đơn vị/cảnh báo |
| IV-UI-03 | Location/category | Đúng F1, không qty chéođơnvị, summary không đổi |
| IV-UI-04 | Đổi view/size | URL/update/resetpage1; không gắn dữ liệu cũ vào nhãn mới |
| IV-UI-05 | Invalid URL | Alert/no invalidrequest; đường khôi phục bộlọc |
| IV-UI-06 | Loading/late response | Status nhìn thấy, response cũ không ghi đè view mới |
| IV-UI-07 | Refresh | Disabled/cachelabel/updatedAt; summary và nhóm đúng snapshot |
| IV-UI-08 | Error lần đầu/retry | Không fakezero; retry đúngquery |
| IV-UI-09 | Error refresh | Cache có nhãn, không báo cập nhật thành công |
| IV-UI-10 | Qempty/unknown-only/zero cost | Phân biệt3trạngthái và fullNULL/0đ |
| IV-UI-11 | Âm/netqty0 | Dâm/E-Hnet0 còn hiện; dấu âm/unknown bằng chữ |
| IV-UI-12 | Kpagination | 25/1, counts/adjustment toàn tập, trang vượt cuối có về1 |
| IV-UI-13 | Refresh co trang | Không mắc trang vôhiệu, về1 với cùng view/size |
| IV-UI-14 | Login/reload/Back-Forward | Giữ groupBy/page/pageSize và trạng thái control |
| IV-UI-15 | R+/R− | Nhóm khácsummary có adjustment toàn tập; không điều chỉnh tùy ý một row |
| IV-UI-16 | L/longname/trùngtên | BigInt chínhxác, không khoa học, ID phân biệt/wrap |
| IV-UI-17 | 320/390/768/1024/1440/zoom200% | Mọi trường tiền/âm/NULL/nhóm/pager đọc được; ghi viewport thực chạy |
| IV-UI-18 | Keyboard/screen reader | Labels/focus/viewselection/status tổng và sốđanghiện chínhxác; test thật không thay bằngsource |
| IV-UI-19 | E2E API→browser | NhậpSP/lot thật →mở report2view/expected; sale/cancel→refresh đốichiếu; không ghép mockUI với fixture khác |
| IV-UI-20 | Links/menu/hồi quy | Đường vàoowner, staffẩn/4tabmobile; Report/Auth/router liênquan không hỏng |

## 8. Cổng thực hiện

1. Người dùng duyệt IV-D1…D5, F1/R+/R−/Q/L/L64/K/M/S, contract/wireframe và test case. Chưa duyệt: chỉ tài liệu, không implementation/test thực thi.
2. Khóa commit, chốt contract/schema, commit test riêng rồi chạy red hợp lệ do thiếu hành vi. Không tính compile/container lỗi là red. Không đổi expected để khớp code; thay yêu cầu phải duyệt lại trước phần phụ thuộc.
3. Implement tối thiểu, green và hồi quy liên quan. Không backfill module cũ hoặc tự làm transferAPI ngoài scope.
4. UI cần nghiệm thu bằng công cụ được phép. Nếu target/screenshot không khớp, dừng; ghi Notrun, không bypass bằng shell/Playwright. Source review/build/merge không thay browser acceptance.
5. Ghi `docs/inventory-value-test-results.md` khi thực thi, gắn log/TRX/commit/env và mapping API/component/CUA/E2E; kết quả tự sinh ignored. PR ghi rõ giới hạn, người dùng tựmerge.

**Bằng chứng hiện tại:** đã đọc spec/schema/stock/MoneyRules và quy ước lãi gộp để xác định dữ liệu khả thi. Chỉ kiểm tra phép tính/đườngdẫn/tính nhấtquán tài liệu; chưa chạy30caseAPI/20caseUI, chưa có red/green, chưa code/DB/migration hoặc build cho nhánh này.
