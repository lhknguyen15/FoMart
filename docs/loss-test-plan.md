# Kế hoạch kiểm thử trước triển khai: Báo cáo Tổn thất

09/12/2026. UC-10/SC-14; liên quan UC-08/09, BR-02/06/08/11/13/15/19/21 và ADR-0005. **Đã duyệt để triển khai:** sau khi trao đổi về merge kế hoạch, người dùng xác nhận “Tiếp tục thực hiện”; khóa LS-D1…D5, expected, contract và wireframe tại `078bba6`/PR #32. Không suy là PR đã merge. Các từ “đề xuất/chờ duyệt/Not run” bên dưới giữ lịch sử trước code; bằng chứng thực thi ghi riêng. Lần “Hãy thực hiện” trước đó chỉ lập kế hoạch; lượt xác nhận này mới cho phép test thực thi/implementation/migration đã mô tả.

PR #30/#31 đã merge vào develop `ac86051`/`7fede87`; CI push/PR head `7a86f28` success. Giữ nguyên kết quả156backend/76frontend và các giới hạn UI của module Giá trị tồn kho. Không bổ sung test toàn bộ module cũ.

Xác minh sau duyệt ngày09/12/2026: PR kế hoạch #32 đã merge `0509328b7abe6f35b877bfeeaf93335ff9f7845b`. Implementation và bằng chứng red/green/CUA cùng những case chưa chạy nằm ở [loss-test-results.md](loss-test-results.md); không đổi expected lịch sử bên dưới thành kết quả chạy.

## 1. Dữ liệu và rủi ro đã đọc

- Spec: tổn thất gồm hàng hủy và thất thoát theo lý do, tính giá vốn; kiểm kê reasonunknown được xếp vào thất thoát, unrecorded_sale thuộc doanh thu ước tính/tỷ lệ ghi nhận.
- DisposalService ghi `stock_moves.unit_cost` snapshot khi duyệt, `doc_type=disposal`, qty âm; phiếu có decided_at. CountService chốt diff lúc gửi, chỉ đổi tồn khi approved và lưu approved_at.
- ADR-0005: sau áp dụng diff, kiểm kê có thể ghi cặp count_adjust bù lô âm, tổng qty0. Cùng count_line_id có cả giảm hàng thực và cân bằng lô. Diff0 vẫn có cặp cân bằng. Không có cột phân biệt hai mục đích trong stock_moves hiện tại.
- Ví dụ: lô tạm−3, lô biết vốn+10, tổng7; đếm6 tạo diff−1. Phần thiếu thực có thể trừ1×100, rồi cân bằng thêm−3×100/+3×NULL. Tổng mọi bút toán âm là400 nhưng tổn thất vật chất của lần đếm chỉ100. Cộng mọi bút toán âm hoặc coi costNULL của bút toán bù nợ là thiếu vốn tổn thất đều sai.
- Không dựa timestamp/ID để đoán “N bút toán đầu”: đây chưa là contract dữ liệu bền vững, các lần SaveChanges có thể đổi thứ tự. Không lấy lot.unit_cost hiện tại hoặc giá bán để viết lại lịch sử.

## 2. Năm quyết định cần duyệt

### LS-D1 — Phạm vi tổn thất

- Disposal approved: bốn reason expired/broken/damaged/other đều tính, lấy lượng trừ thực theo từng dòng chứng từ và các stock_moves của dòng.
- Count approved, diff<0: loss và unknown tính vào thất thoát; **đề xuất other âm cũng tính**, giữ nhãn “Điều chỉnh giảm khác” riêng để không giấu chi phí giảm chưa phân loại. Đây là quyết định cần duyệt vì spec chưa nói rõ reasonother.
- Unrecorded_sale không tính tổn thất để tránh trộn doanh thu ước tính; diff0, diff>0, bỏ qua chưa đếm, phiếu chưa duyệt/đã hủy không tính. Không tính sale/sale_cancel, receipt/receipt_cancel, transfer hoặc suy giảm giá trị chỉ vì lô hết hạn còn trong kho.
- Không tính cặp cân bằng lô là tổn thất, không đưa khoản chênh vốn khi cân bằng lô vào báo cáo này. Không triển khai Tỷ lệ ghi nhận/đặt hàng hay đổi phương án kế toán các module cũ.

### LS-D2 — Kỳ ghi nhận và quyền

- Owner only, staff403 kể cả staff_can_see_cost=true. From/to là ngày VN bao gồm hai đầu, tối đa366ngày, from<=to<=hôm nayVN. Backend yêu cầu đủfrom/to; UI mặc định đầu tháng→hôm nay.
- Ghi nhận disposal theo decided_at của approved, count theo approved_at. Không dùng ngày tạo/gửi hay stock_moves.created_at. Chụp T một lần, chỉ chứng từ được duyệt<=T; updatedAt UTCZ. Kỳ cũ không đổi vì mở ngày khác, trừ dữ liệu lịch sử được sửa ngoài luồng (không hỗ trợ sửa ở module này).
- Dữ liệu chứng từ/nguyên nhân đã duyệt và cost snapshot là lịch sử; tên sản phẩm/vị trí/đơn vị là danh mục hiện tại, giữ inactive và ID phân biệt tên trùng.

### LS-D3 — Snapshot giá vốn phần thiếu thực của kiểm kê

**Đề xuất migration mới**, không sửa migration cũ/scaffold bằng tay:

- Bảng `inventory.count_loss_snapshots`, PK/FK count_line_id, snapshot_version=1, base_qty BIGINT>0, known_base_qty/unknown_base_qty BIGINT>=0, known_cost DECIMAL(28,4)>=0, recorded_at DATETIME2(3)UTC. CHECK known+unknown=base; knownqty0 thì knowncost0. Có FK count_line; không lưu bản ghi cho diff>=0 hoặc dòng bỏ qua.
- Khi duyệt dòng diff<0, lấy **primary AllocationResult trước NormalizeLotsAsync**: base_qty=−diff, known_cost=sum(qty×cost) phần biết, unknown_base_qty=sumqty phầnNULL. Ghi snapshot cho mọi reasonâm, kể cả unrecorded_sale (report này loại theo LS-D1), để giữ dữ liệu gốc cho báo cáo sau. Giá vốn0 là đã biết.
- Snapshot và stock_moves/approved commit cùng transaction; một snapshot/dòng, rollback không để snapshot mồ côi, retry không nhân bản. Không sửa report khi đọc, không backfill tự động lịch sử. Dữ liệu snapshot bất biến trong luồng app; migration phân quyền đọc/thêm phù hợp role hiện có, không mở quyền sửa stock/ledger.
- Thay đổi CountService/Repository chỉ phục vụ chụp giá vốn của phần thiếu; giữ nguyên thuật toán phân lô, diff, cân bằng lô, quyền và response hiện hành. Test hồi quy tập trung phần bị tác động; không tự triển khai lại module kiểm kê. Chốt DDL/contract sau khi duyệt, bổ sung ADR về phân tách tổn thất/cân bằng lô trước implementation.

**Lịch sử chưa có snapshot:**

1. Nếu toàn bộ count_adjust của dòng đều âm, tổng qty_change=diff, product/location/FK khớp, thì không có cặp cân bằng dương trong dòng: lấy cost snapshot từ stock_moves. CostNULL giữ unknown phần tương ứng. Không lấy unit_cost từ bảng lots.
2. Nếu có move dương, thiếu move, tổng không khớp hoặc snapshot không hợp lệ, **không suy ra giá vốn phần thiếu**: lossNULL, knownLoss0 cho dòng đó, unknownBaseQty=−diff, unattributedLineCount1. Vẫn tính số dòng/sản phẩm/chứng từ và lượng thiếu thực theo diff; UI giải thích thiếu căn cứ phân bổ lịch sử. Phần này khác costNULL thực sự của primary allocation.
3. Với disposal approved thiếu moves hoặc tổng lượng trừ không bằng base_qty, áp dụng cùng trạng thái không đủ căn cứ, không coi là0tổn thất. Không “sửa dữ liệu” trong report.

Đánh đổi: lịch sử có thể hiển thị chưa đầy đủ thay vì một con số suy đoán. Phương án chỉ cộng ledger không cần migration bị loại vì ví dụ cân bằng ở mục1; phương án backfill dựa thứ tựID không đủ bảo đảm. Nếu chọn chính sách khác, phải sửa quyết định và expected trước khóa test.

### LS-D4 — Số tiền và thiếu dữ liệu

- Tổn thất là chi phí không âm của lượng giảm thực, không dùng số âm của stock_moves trực tiếp làm tiền âm. Chính xác decimal rồi MoneyRules.RoundDong một lần mỗi scope, nửa đồng ra xa0. Không round từng lot/dòng trước tổng.
- Totals: lineCount (dòng chứng từ nghiệp vụ, không phải số move), documentCount distinct(source,docId), productCount distinct, unknownLineCount, unknownCostLineCount, unattributedLineCount, isComplete, knownLoss và loss. UnknownLineCount là hợp hai loại thiếu, mỗi dòng chỉ đếm1; knownCost thiếu một phần vẫn giữ phần cost biết. Unattributed cả dòng không nhận phần biết suy đoán.
- Có thiếu dữ liệu trong scope thì lossNULL/isComplete=false. Giá vốn0 thật là loss0/complete; empty cũng0/complete nhưng counts0. KnownLoss không mang nhãn “tổng tổn thất” khi chưa đầy đủ.
- Money và qty JSON là chuỗi số nguyên, frontendBigInt, có fixture tiền vượtInt64. Không tổng chai/kg/hộp ở summary hoặc nhómreason/location. Product có baseQty và unknownBaseQty theo đơn vị cơ sở hiện tại.
- knownLossAdjustment = round(tổng exact toàn kỳ) − tổng round(mọi nhóm của groupBy), trước phân trang, không chỉ trang. Tổng toàn kỳ không bằng cộng các số đã round nếu chưa thêm khoản bù.

### LS-D5 — Nhóm, phân trang và snapshot đọc

- groupBy=reason mặc định | product | location. Không search/filterreason/source/category/Excel/drill-down mới ởv1. Source vẫn hiện trong reason và summary breakdown.
- Reason tách nguồn: disposal:expired, disposal:broken, disposal:damaged, disposal:other, count:loss, count:unknown, count:other; thứ tự như liệt kê, chỉ hiện nhóm có dòng. Không gộp hai reasonother. Product/location IDtăng. Page>=1,size25/50default25.
- Summary, breakdown2nguồn, mọi nhóm, metadata, snapshot cost và trang đọc cùng một DB snapshot; không join nhiều move làm nhân số dòng chứng từ. DocumentCount không cộng từ các nhóm vì một phiếu có nhiều reason/product/location.
- Trang vượt cuối items[] nhưng summary/breakdown/adjustment nguyên vẹn; empty totalPages0. UI đổi cách xem/pageSize về1, refresh co trang về1. Groupkey ổn định theoID/source:reason, không theo tên.

## 3. Fixture F1 — expected tính độc lập

T=2026-12-09T05:00:00Z, from2026-12-01/to2026-12-09 VN. SP A,B,C,D,E tăngID, đơn vịchai; A/E trùng tên, D inactive. Vị trí Kệ1/Kho2. Mọi chứng từ dưới đây approved trong kỳ, trừ dòng loại rõ. Qty là lượng mất dương; count thực lưu diffâm.

| Dòng | Chứng từ/nguồn/lý do | SP/vị trí | Qty | Phân bổ giá vốn phần mất | Known exact | Unknownqty |
| --- | --- | --- | ---: | --- | ---: | ---: |
| D1 | XHα/disposal/expired | A/Kệ | 2 | 2×1000.2500 | 2000.5000 | 0 |
| D2 | XHβ/disposal/broken | B/Kho | 3 | 3×500 | 1500 | 0 |
| D3 | XHα/disposal/damaged | A/Kệ | 1 | 1×1000.2500 | 1000.2500 | 0 |
| D4 | XHβ/disposal/other | C/Kho | 4 | 4×0 | 0 | 0 |
| D5 | XHγ/disposal/expired | E/Kệ | 2 | 2×NULL | 0 | 2 |
| C1 | KK1/count/loss | A/Kho | 2 | snapshot:1×1200.5 và1×NULL | 1200.5000 | 1 |
| C2 | KK2/count/unknown | D/Kệ | 1 | snapshot:1×2000 | 2000 | 0 |
| C3 | KK3/count/other | B/Kho | 1 | lịch sử sạch:1×0.5 | 0.5000 | 0 |
| C4 | KK4/count/loss | E/Kho | 1 | lịch sử có cặp cân bằng, không đủ căn cứ | 0 | 1 |

D5 provisional tồn dương là fixture biên có nhãn, không giả định receiptproduction tạo costNULL. Dựng kho qua chứng từ/stock_moves/trigger; không UPDATE stock, xóa sổ hoặc tắt constraint. C4 có diff−1 và moves−1known/−3known/+3NULL: không suy unknowncost của phần mất, phân loạiunattributed. Snapshot của C1 chỉ ghi phầnprimary, không cặpnormalize.

Loại: pending/rejected disposal, counting/submitted/cancelled count; countdiff0 cónormalize−3/+3, countdiffdương, countunrecorded_sale−3, receipt/sale/transfer/cancel, chứng từ approved ngoài kỳ. Chứng từ tạo ngoài kỳ nhưng approved trong kỳ được tính; tạo trong kỳ nhưng approved sau kỳ bị loại.

**Summary:**9line,7document (3XH+4KK),5product,3unknownline (D5,C1,C4),2unknownCostLine (D5,C1),1unattributed(C4), knownexact7701.7500→knownLoss"7702", lossNULL/isCompletefalse. Không summaryqty.

| Breakdownnguồn | Lines/docs/products | Known exact→knownLoss | Unknownlines/cost/unattributed |
| --- | --- | --- | --- |
| disposal | 5/3/4 (A,B,C,E) | 4500.7500→4501 | 1/1/0 |
| count | 4/4/4 (A,B,D,E) | 3201.0000→3201 | 2/1/1 |

| Nhómreason theo thứ tự | KnownLoss | Loss | Lines/docs/products |
| --- | ---: | --- | --- |
| disposal:expired | 2001 | NULL | 2/2/2 |
| disposal:broken | 1500 | 1500 | 1/1/1 |
| disposal:damaged | 1000 | 1000 | 1/1/1 |
| disposal:other | 0 | 0 | 1/1/1 |
| count:loss | 1201 | NULL | 2/2/2 |
| count:unknown | 2000 | 2000 | 1/1/1 |
| count:other | 1 | 1 | 1/1/1 |

Reasonrounded tổng7703 nên adjustment"-1". DocumentCount cộng nhómreason=9 nhưng toàn kỳ7, vì XHα/XHβ mỗi phiếu có2reason.

| Product | BaseQty/unknownqty | Known exact→knownLoss | Loss |
| --- | --- | --- | --- |
| A | 5/1 | 4201.2500→4201 | NULL |
| B | 4/0 | 1500.5000→1501 | 1501 |
| C | 4/0 | 0→0 | 0 |
| D | 1/0 | 2000→2000 | 2000 |
| E | 3/3 | 0→0 | NULL |

Productadjustment0. Kệ4lines/3docs/3products, known5000.75→5001,1unknowncostline; Kho5lines/4docs/4products, known2701→2701,2unknownlines (1cost,1unattributed). Locationadjustment0. Tổng productCountlocation7 không phải global5.

### Fixture biên

- **N mới/lịch sử:** ví dụ mục1 với lossdiff−1, primaryknown100 vànormalize−3known/+3NULL. Mới cósnapshot: known/loss100, qty1, complete. Lịch sửkhôngsnapshot: known0/lossNULL,unattributed1/unknownqty1; không báo400 hoặc300. Diff0 cócặpnormalize: khôngitem/count/value.
- **H sạch:** dòng lịch sửchỉmovesâm−2×100.25/−1×NULL,sumdiff−3: known200.5→201,lossNULL, unknownqty1; nếu cả3qtycost0:full0/complete. Thiếu/mismatch snapshot/ledger:unattributed cảdòng, không fallbacklotcost.
- **R:**3nhóm biết vốn0.5 mỗi nhóm: summary1.5→2, mỗi nhóm1, adjustment−1;3SP cùngreason/location thì productadjust−1 nhưngreason/location0. Tách từng0.25+0.25 cùngscope chứng minh round sau cộng. Trang ngoài cuối vẫn cùngadjustment.
- **L:** countprimaryqty2.000.000.000×cost9999999999.9999: known/loss"19999999999999800000",qty"2000000000". Nằm trong decimal(28,4), vượtInt64. Không dùng responseDisposalLossValue long cũ để làm oracle hoặc phụ thuộc; không đổi contract tiền modulecũ ởv1.
- **K:**26SP/26dòng biết vốn, mỗiqty1/cost1; mộtXH có26lines: globaldocumentCount1,productCount26,known/loss26. Productpages25/1/0,size50=26;reason/location1group, resetpage1. Dựng1phiếu nhiều vị trí để chứng minh docCountglobaldistinct khôngsumlocation.
- **Q:** empty complete/known0/loss0,counts0,items[],pages0. Unknown-only cólinecount>0,known0/lossNULL,khácempty. Source không có dòng vẫn breakdown0,không tự làm reportincomplete.
- **B:** đầu kỳVN2026-12-01=2026-11-30T17:00Z; cuối kỳ09/12 exclusive=2026-12-09T17:00Z. Duyệt trước/đúng/sau mốc ±1ms; samecreatedAt/movetime khácapprovedAt; leapday/qua năm/366ngày, futureapproval>T loại.
- **M:** sửa tên/category/giábán/lotcosthiện tại trong fixture không đổi snapshotcost report. Unitname hiện tại đổi hiển thị; không sửa factor tráiBR-12. Approvedreason/status không tạo API sửa mới.
- **S:** read-only auditstock/moves/lots/sales/countlines/snapshots trước-sau; commitbarrier ghiapproval+moves+snapshot trong1transaction, report trước/sau không đọc nửa trạng thái. Rollback/retry snapshot không nhân đôi.

## 4. Contract đề xuất, chưa khóa

`GET /api/reports/loss?from=2026-12-01&to=2026-12-09&groupBy=reason&page=1&pageSize=25`. EnvelopeHTTPResponseData hiện có. Anonymous401/staff403, invaliddate/group/paging400 kể cả groupByrỗng. Không nhận asOf lịch sử.

Response: from,to,updatedAt,groupBy,page,pageSize,totalCount,totalPages,summary,sourceBreakdown,knownLossAdjustment,items.

Totals = lineCount,documentCount,productCount,unknownLineCount,unknownCostLineCount,unattributedLineCount,isComplete,knownLoss:string,loss:string|null. `sourceBreakdown` luôn2phần tử source=disposal/count vàtotals, độc lập tổng nhóm/trang.

Item = key:string,kind:reason|product|location,id:int|null,name,source:string|null,reason:string|null,baseQty:string|null,unknownBaseQty:string|null,baseUnitName:string|null,totals. Reasonkey=source:reason,idNULL; product/locationkey=kind:id. Source/reason chỉ có ởreasonitem,qty/unit chỉ có ởproductitem. Groupkind vàkey, không tên, phân biệt trùngnhãn.

Không trả raw exactcost/stockmoves hoặc tổngqty chéođơnvị. Không dùng sourceBreakdown đãround để tínhsummary. Mọi tiền/qty có khả năng lớn giữstring; countsnumber. Các label thiếu căn cứ lịch sử và costNULL đều dẫnfullNULL, nhưng có counts riêng để giải thích.

## 5. Case backend/API — tất cả Not run

| ID | Tình huống | Expected |
| --- | --- | --- |
| LS-01 | Anonymous | 401envelope |
| LS-02 | Staff bật/tắt xem vốn, owner | 403/403/200 |
| LS-03 | F1 mặc địnhreason | Summary7702/NULL,9lines/7docs/5SP, đúng7nhóm/adjust−1 |
| LS-04 | F1product | A5/known4201/NULL…E3/known0/NULL; adjust0 |
| LS-05 | F1location/breakdown | Kệ5001/Kho2701, nguồn4501/3201; countsdistinct đúng |
| LS-06 | Bốn reasondisposal | Tínhapproved thực, otherkhôngnhầmcountother |
| LS-07 | Countloss/unknown/otherâm | ĐúngLS-D1; unknownkhôngcoi0loss |
| LS-08 | Countunrecorded_sale | Loại, không cộng doanhthuước tính |
| LS-09 | Diff0/dương/bỏqua | Loại dù cónormalize; không tạo0lossitem |
| LS-10 | Pending/rejected/cancelled/submitted | Không ghi nhận trướcduyệt |
| LS-11 | Nsnapshot primary+normalize | Loss100 thay400; unknownnormalize không làmprimary thiếuvốn |
| LS-12 | Nlegacy cómixedmoves | Unattributed1/lossNULL,khôngđoántheoID |
| LS-13 | Hlegacy sạch,multilot,NULL/0 | Known201/NULL vớiunknownqty1;zerođủvốn |
| LS-14 | Missing/mismatchmoves/snapshot | Unattributedcảdòng, không0 giả hoặc tínhlotcostmới |
| LS-15 | Một dòng nhiều moves/docnhiềudòng | Linecount9 khôngđếmmoves; globaldocdistinct |
| LS-16 | Ngàyapprovalvstạophiếu/movetime | TheoapprovedAt/decidedAt, đúnggiờVN |
| LS-17 | Biênms/UTC/qua năm/nhuận | B, chụpT1lần, UTCZ, future>Tloại |
| LS-18 | Validationrange/group/page | Required,366daysinclusive,future/bad/empty/overflow400 |
| LS-19 | Rrounding/adjustment3view | Roundscope1lần, adjusttoàntập khôngtheotrang |
| LS-20 | LdecimalvượtInt64 | Exactstring19999999999999800000,khôngoverflow/floatloss |
| LS-21 | Kpagination/coarsen | 25/1/0,size50=26;summary/doc/adjustgiữ |
| LS-22 | Qempty/unknown-only | Phân biệtcomplete0vớiNULL;sourceemptykhôngfail |
| LS-23 | Currentmetadata/inactive/trùngtên | TáchID,tên/unitcurrent,costsnapshotkhôngđổi |
| LS-24 | Ownerdisposalautoapprove | APIthật tăngtổn thất ngay khi commit; ledger sạch |
| LS-25 | Staffdisposalpending→approve/reject | Chỉapprovevàđúngngày;rejectkhôngtăng |
| LS-26 | CountAPI âm→snapshot→report | Một snapshotprimarytrướcnormalize, đúngcost/lượng/reason |
| LS-27 | Countzero/positive/unrecordedsale | Giữresponse/stocklogiccũ, reportloại; âmexcludedreasonvẫnsnapshot |
| LS-28 | Transactionrollback/retry/duplicate | Khôngsnapshotmồcôi/nhânđôi, lỗiAPIcũgiữ,ledgerclean |
| LS-29 | Read-onlyaudit | Reportkhôngghi/backfill/reprice chứngtừ/snapshot |
| LS-30 | Commitbarrier/concurrency | Approval+moves+snapshot cùngcommit; summary/groups/page nhấtquán |

Fixture/oracle không gọi service report để tự tạoexpected. SQL Server Testcontainers riêng; TimeProvider thay trong testhost, không chỉnhOS/config production. Migration test chạy trên database có lịch sử sạch/ambiguous và database mới; không tự backfill số tiền. Mỗi testdata có nhãn, chuyển tồn qua ledgertrigger.

## 6. UI/luồng và wireframe đề xuất

Route `/bao-cao/ton-that`, owner sidebar và link từ Tổng quan/các trangReport. Giữ4tabtácvụmobile, tên “Tổn thất”. Kế thừa DESIGN/Operate, DataTable/thẻmobile, màu/tokens/font và patternReport hiện có. Không tạo visualworld hoặc thư việnUI mới.

```text
Tổn thất                                      [Giá trị tồn]
Hàng hủy và chênh lệch kiểm kê được phân loại là tổn thất
[Từ ngày] [Đến ngày] [Xem báo cáo]     Hôm nay / 7ngày / Tháng này
Đang xem 01/12–09/12/2026 · Cập nhật12:00 (VN)          [Làm mới]
Toàn kỳ
Tổn thất đầy đủ: Chưa xác định đầy đủ
Phần đã biết giá vốn: 7.702đ
3 dòng chưa đầy đủ: 2 dòng thiếu giá vốn, 1 dòng thiếu căn cứ lịch sử
9 dòng · 7 chứng từ · 5 sản phẩm
Xuất hủy: phần biết4.501đ/chưa đầy đủ · Kiểm kê: phần biết3.201đ/chưa đầy đủ
[Xem theo: Lý do | Sản phẩm | Vị trí]
Lý do/nguồn | Phần đã biết | Tổn thất đầy đủ | Số dòng/chứng từ | Lưu ý
Xuất hủy–Hết hạn   2.001đ   Chưa xác định đầy đủ          2/2
…
Bù làm tròn mọi nhóm: −1đ (không phải riêng trang)
[25/trang] [Trước] Trang1/1 [Sau]
[Cách tính và dữ liệu lịch sử ▸]
```

Dateform RHF/Zod: draftchưaápdụng có nhãn, submit/preset mới đổiURL/refetch; group/pageSize giữrangeđãápdụng vàresetpage1. URLfrom/to/groupBy/page/pageSize, reload/Back/Forward/login giữquery. InvalidURL báođúngvàcóđườngphụchồi, khôngrequestinvalid. Querykeyđủ5tham số, khônggiữdatachếđộ cũ dưới nhãn mới. Cùngfilterrefreshgiữcachecónhãn/disable; lỗi không báo fakezero; refreshcotựvề1, deeplinkvượtcuốicónútvề1.

Không nhãnknownLoss thành “Tổng” khi fullNULL; không tựsuyunattributed làcostNULL hoặcchi phí0. Cộtproduct có qty/unit/unknownqty; reason/locationchỉcounts, khôngqtychéođơnvị. Hiệnnguồntrongreason để phân biệtother; đếmphiếukhôngcộng từnhóm. Bùroundingcho mọi nhóm. TiềnBigInt/dấu vàID/têndàiwrap; dùngoverridewhitespacephùhợpDataTable, khônglặplỗiCSSnowrap của module trước. Giải thích hếthạnchỉ tính khi đãxuấthủy, khôngtựcoi tồn hếthạn là tổnthất.

### Case UI/E2E — tất cả Not run

| ID | Case | Expected |
| --- | --- | --- |
| LS-UI-01 | Owner/staff/menu/deeplink | Ownerđược,staffkhôngrequest/khôngmenu;server403riêng |
| LS-UI-02 | F1reason/summary/source | 7702/NULL,3dòngthiếu,2nguồnriêng,adjust−1 |
| LS-UI-03 | F1product/location | Qtychỉproduct,countsdistinct,adjust0,đúngnhóm |
| LS-UI-04 | Date draft/submit/preset | Khôngfetchdraft,nhãnrangeđangxem,resetpage1 |
| LS-UI-05 | InvalidURL/form/datefuture | Lỗirõ,khôngquerysai,khôiphụchợp lệ |
| LS-UI-06 | Loading/late response | Cóstatus/khôngdữliệucũghiviewmới |
| LS-UI-07 | Refreshcached | Disable/nhãncache/timestampchỉthànhcông |
| LS-UI-08 | Firsterror/retry | Khôngfake0,retryđúngrange/view |
| LS-UI-09 | Refetcherror | Cachecónhãn,khôngbáomớithànhcông |
| LS-UI-10 | Qempty/zero/unknown | Phânbiệt3trạngthái,nguồnemptykhôngthiếuvốn |
| LS-UI-11 | Nlegacy/new | GiảithíchthiếucăncứkhácvốnNULL,khônghiện400sai |
| LS-UI-12 | Kpagination | 25/1/0,size50,summary/doc/adjusttoàntập |
| LS-UI-13 | View/size/refreshco | Resetpage1,khôngmắctrangvôhiệu |
| LS-UI-14 | URL/login/reload/history | Giữrange/group/page/size vàformápdụng |
| LS-UI-15 | Rrounding | Bù−1toànnhóm,khôngtựđiềuchỉnhrow |
| LS-UI-16 | LBigInt/têndài/trùngtên | Chínhxác,khôngkhoahọc,ID/wrap/NULLrõ |
| LS-UI-17 | 320/390/768/1024/1440/zoom200 | Header/form/summary/bảngthẻ/pager đọcđược,ghi kíchthướcthựctest |
| LS-UI-18 | Keyboard/screenreader | Formlabel/focus/group/status/error,kiểmtrathậtkhôngsuytừsource |
| LS-UI-19 | API→browsercùngDBtest | Receipt/stock→disposalpending/approve→report; countâm+normalize→report100; khôngghépmockUIvớiAPIkhác |
| LS-UI-20 | Nav/hồiquy | Ownerlinks/4tabmobile;Report/Auth/router/Countliênquan khônghỏng |

## 7. Cổng duyệt và bàn giao

1. Duyệt LS-D1…D5, đặc biệt countotherâm, ngàyapproved, snapshotschema và lịch sửambiguous; F1/N/H/R/L/K/Q/B/M/S, contract vàwireframe. Chưa duyệt thì chỉ tài liệu này, không DDL/testthựcthi/implementation.
2. Khóa commit kế hoạch, chốt ADR/schema/contract; commit test trước code. Red phải do thiếu hành vi, không do compile/container/migrationfixture sai. Nếu phát hiện expected sai, giải trình và duyệt lại trước phần phụ thuộc; không sửa theo kết quả code.
3. Implement domain/repository/service/controller/snapshotwrite rồi UI; green và hồi quy trực tiếp Count/Disposal/Report/MoneyRules/Auth/router. Không backfill module cũ ngoài phần snapshot cần thiết đã duyệt.
4. CUA/browserevidence bằng công cụ được phép, đúngwindow và DBtest riêng; không scripts/launcherImpeccable/CDP/Playwrightshell thay thế khi bị chặn. Case chưa chạy ghiNotrun; build/component/CI/merge không thay nghiệm thuUI. ReviewA/B/audit/polish theo skill khi triển khaiUI.
5. Tạo `docs/loss-test-results.md` khi thực thi, mapping từngcase/API/component/CUA/E2E,log/TRX/commit/env vàgiới hạn. Người dùng tựmerge. DashboardArtifactData hiện khôngcócôngcụ, khôngtuyênbốđãcậpnhật.

**Bằng chứng ở bước này:** chỉ đọc spec/schema/ADR/CountService/DisposalService/allocator/normalizer, kiểm tra số học expected và đường dẫn. 30casebackend/20caseUI là kế hoạch, không phải50testpass. Không chạyDB hoặc thay đổi nghiệp vụ hiện có trong nhánh tài liệu.
