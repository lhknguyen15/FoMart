# Bằng chứng kiểm thử Giá trị tồn kho

09/12/2026. Người dùng duyệt “Hãy thực hiện”, khóa IV-D1…D5/fixture/expected/contract/wireframe ở `72810e3`. PR kế hoạch #30 vẫn open/merged=false khi xác minh trong phiên này. Không tự merge. Nhánh `feature/report-inventory-value`, implementation `3efee9f`; không migration hoặc đổi schema/scaffold, không backfill module cũ.

Đã mở [draft PR #31](https://github.com/lhknguyen15/FoMart/pull/31) vào develop. Giữ draft để review giới hạn browser còn lại; người dùng tự merge. `frontend/package-lock.json` xuất hiện diff metadata dev/devOptional trong lúc làm việc, không đổi phiên bản package; không đưa diff ngoài phạm vi này vào PR, giữ ở working tree.

## Test trước code và kết quả

- `d78f26d`: contract đã duyệt và test API/component riêng trước implementation. `7dc84d2`: test menu/auth; `d8065d4`: rounding ba cách nhóm, clock một lần, UI semantic group; `8142ac8`: metadata hiện tại và tên fixture không cảnh báo. Bổ sung coverage sau lượt đầu được ghi đúng lịch sử, không coi tất cả assertion đều đã chạy red trước code.
- API red hợp lệ: **40 fail / 1 pass / 41 executions**, lỗi thiếu endpoint404; anonymous fallback401 đã pass. Docker ban đầu chưa chạy là lỗi hạ tầng, không tính red. `backend/TestResults/inventory-value-red.log`, `inventory-value-red.trx`.
- Component red: **20 fail**, chưa có InventoryValuePage; `backend/TestResults/frontend-inventory-red.log`. Menu red: owner thiếu link, staff/4tab đã pass, `inventory-value-nav-red.log`. Review red: thiếu semantic group/location explanation, `inventory-value-review-red.log`. Không đổi expected để hợp thức hóa implementation.
- API green lượt đầu40/41, tập rỗng500. Sửa aggregate vô hướng giữ summary tập rỗng; lượt2 **41/41 pass**, `inventory-value-green-2.log/.trx`. Bộ test mở rộng thành **43 executions** cho30case API.
- Hồi quy đầu113pass/41fail do hai WebApplicationFactory song song làm bootstrap Serilog static báo “logger is already frozen”, không phải red tính năng. Đặt hai lớp report host vào cùng xUnit collection để chạy tuần tự; không sửa cấu hình logger production.
- Hồi quy sau sửa: **156/156 pass, 0 skipped** =113report cũ +43valuation; `backend/TestResults/inventory-value-final.log/.trx`. Có một warning tên collection ở lượt này, đã đổi tên fixture; kết quả xác minh cuối ghi bên dưới.
- Hồi quy xác minh cuối **156/156 pass, 0 skipped, không warning build**, gồm metadata đổi category/base-unit name: `backend/TestResults/inventory-value-final-verified.log/.trx`; code sau đó commit `3efee9f`. Không đổi source sau kiểm chứng này ngoài tài liệu.
- Frontend cuối **76/76 pass**,7files =51cũ +21componentvaluation +3menu/tab +1authreturn. `backend/TestResults/frontend-inventory-final.log`. Component/jsdom không phải browser test.
- Build/lint frontend cuối qua: `inventory-value-build-final.log`, `inventory-value-lint-final.log`. CSS build phải chứa `white-space:normal!important` cho override cột mới.
- SQL Server2022 Testcontainers riêng, .NET10, pipeline/JWT thật; clock chỉ thay trong test host, không đổi OS/config production. Node23.7.0/Vitest4.1.12/jsdom cho component; Windows/Chrome cho CUA. Logs/TRX/TestResults/dist ignored, không commit dữ liệu tự sinh hoặc token.

## Mapping API

| Case | Bằng chứng thực thi |
| --- | --- |
| IV-01/02 | 401/403; staff_can_see_cost=true vẫn403 |
| IV-03…11 | F1 cả3view, summary6902/NULL,11rows/6products/4unknownrows/3unknownproducts/4negativerows; net0 và vốn0/NULL riêng |
| IV-12 | Ba sale thật cùng lô, stock/cost không nhân theo số chứng từ |
| IV-13/14 | R+/R− product và ba location/category riêng, adjustment−1/+1; −0.4 thành chuỗi0 |
| IV-15/16 | Inactive/expiry, đổi tên/category/base-unit name hiện tại và giá bán không sửa giá vốn lô; không đổi factor trái BR-12 |
| IV-17 | Money9007199254800001/qty4000000001 và money19999999999999800000 dạng chuỗi, vượtInt64 |
| IV-18/19 | Empty đủ vốn0 khác unknown-only known0/fullNULL |
| IV-20/21 | Invalidgroup kể cả rỗng, page/size sai/overflow400 |
| IV-22/23 | 26SP phân trang25/1/0,size50; toàn tập/adjustment giữ qua trang, thay theo cách nhóm |
| IV-24 | Distinct toàn tiệm6, locationcounts6+4=10 |
| IV-25/26 | Receipt/count/disposal và sale/cancel qua API thật; số tiền thay đúng và ledger sạch |
| IV-27 | Transfer/lines/hai moves cùng transaction fixture; đổi location, không đổi summary/product/category. Không phải nghiệm thu transfer API mới |
| IV-28 | Audit JSON đầy đủ stock/lots/moves/sale_lines trước-sau, không ghi dữ liệu |
| IV-29 | Transaction barrier trước/sau commit: qty1→3, value1→2, row1→2, không đọc uncommitted. Một statement SQL hỗ trợ cùng snapshot; chưa có stress/commit chen giữa một request đọc nhiều statement |
| IV-30 | Chụp clock1lần/request, biên ngày/năm VN, UTCZ và decimal4chữ số |

Repository chỉ tải các nhóm đã aggregate cùng summary trong một statement RCSI. Service round bằng MoneyRules.RoundDong trên mọi nhóm rồi mới phân trang (quy mô300–1.000mã hàng); không tải stock history hay nhân theo chứng từ. Cách này giữ một nguồn quy tắc rounding cả tiền vượtInt64. Cần đánh giá lại kích thước payload nội bộ nếu mở rộng quy mô danh mục/vị trí rất lớn.

## CUA và E2E thực tế

Đã dùng skill computer-use qua `node_repl`/`@oai/sky`, thao tác UI native, không Playwright/shell browser/CDP script. Lần đầu auto-review từ chối mở ClickUp ngoài phạm vi; không bypass. Người dùng tắt ClickUp và cho phép chạy lại cửa sổ localhost. Lần sau ảnh/AX đã khớp. Mở tab test riêng, đăng nhập qua UI vào `http://127.0.0.1:5188`, proxy tới API/container test riêng của InventoryValueReviewHost; không dữ liệu FoMart của người dùng.

- F1 qua UI:6SP/11rows, known6902/fullchưađủ, âm/zero/NULL/net0; locationKệ1201/Kho5701, categoryuncat0/drink6402/food500. Số liệu từ API thật cùng database, không mock.
- Chrome device toolbar qua UI: responsive320/390/768/1024/1440 ×844CSSpx; ảnh xem ở preview75% (đây là scale preview, không zoom nội dung). Quan sát header/summary và thẻ/pager ở390, thẻ cảnh báo ở320, thẻ/pager768, bảngcategory1024, bảnglocation1440. Không khẳng định đã chạy mọi tổ hợp case ở mọi viewport.
- Zoom trình duyệt thật200%: header/cáchxem, summary, thẻlocation, khoản bù vàpager đọc được qua cuộn; khôi phục100% sau test. Không phải test thiết bị thật.
- Keyboard: click Sản phẩm →Tab hiện focus Vị trí →Space đổi URL sanglocation, summary giữ nguyên. AX focused_element đôi lúc vẫn báo addressbar nên đối chiếu focus bằng screenshot và kết quả URL. Chưa screen reader thật hoặc toàn bộ chuỗi focus/keyboard mọi control.
- E2E trong cùng API/database/browser: F1known6902; tạoSP “IV E2E” và hoàn tấtreceipt3chai×cost100 qua API → UIreload/category+product thấyknown7202,7SP/12rows, productqty3/value300. API sale1chai → bấm Làm mới UIknown7102/productqty2/value200; APIcancel → làm mớiUIknown7202/qty3/value300. Ledger-check0violation. Setup sale lần đầu dùng UUIDv4 bị400 theo contract; sửa runner dùng UUIDv7, không sửa production/testexpected.
- Đây là **API thao tác → browserreport**, chưa nghiệm thu màn hình nhập/bán/hủy bằng UI (ngoài module mới). Timestamp của host CUA dùng TimeProvider.System thực tế; clockT cố định chỉ trong test HTTP, không gắn nhãn sai giờ05:00Z cho ảnh10:36…10:45VN.
- Console từng có401refresh từ phiên cũ của origin test khi database mới và thông báo async listener/channel closed không có stack ứng dụng. Chưa quy nguyên nhân thông báo listener cho FoMart hay extension; không tuyên bố console hoàn toàn sạch. Report/load/refresh vẫn hoạt động trong các bước quan sát.
- Tab test riêng đã đóng, zoom đã về100%; Vite dừng qua session87778, host dừng bằng StopFile trong TestResults và tựdispose container. Manual host báo1pass chỉ là vòng đời phục vụ CUA, không cộng vào156acceptance tests.

| Case UI | Bằng chứng / giới hạn |
| --- | --- |
| IV-UI-01 | API quyền/component/menu; staff browserdeep link chưa chạy |
| IV-UI-02/03 | Component +CUA F1 cả3view với API thật |
| IV-UI-04/05/06 | Component URL/reset/invalid/loading/late response; browser đổi view đã chạy, invalid/late cưỡng bức chưa chạy |
| IV-UI-07 | Componentcache/disable +CUA refreshsau sale/cancel; loadingngắn chưa chụp được riêng |
| IV-UI-08/09 | Component firsterror/retry/refetcherror; browser ngắt mạng chưa chạy |
| IV-UI-10/11 | Component empty/unknown/zero/âm/net0; CUA F1zero/unknown/âm/net0, emptybrowser chưa chạy |
| IV-UI-12/13 | Component paging/out-of-range/co-trang; browserK26 chưa chạy |
| IV-UI-14 | Component history/authreturn vàCUA login giữ deep link/reload |
| IV-UI-15/16 | API+component adjustment/BigInt vượtInt64; browserR+/R−/longname/L64 chưa chạy |
| IV-UI-17 | Đã xem cácviewport/zoom nêu trên vớiF1; chưa mọi tổ hợp fixture/physicaldevice |
| IV-UI-18 | Componentsemantics +CUATab/Space; screenreader/thứtựfocusđầyđủ Notrun |
| IV-UI-19 | CUA APIreceipt→report2views→APIsale/cancel→UIrefresh; không thao tác chứng từ bằng UI |
| IV-UI-20 | Componentowner/staff/4tabs/Auth/router; CUAownersidebar/mobile4tabs thấy được; links mọi trang chưa bấm hết |

## Review độc lập và giới hạn

Impeccable AssessmentA vàB là hai agent cô lập; A kết thúc trước khi B vào tổng hợp. A source-only28/40 trước chỉnh sửa, phù hợp Operate, đề nghị rõ nghĩa thiếu vốn/count vị trí, bớt văn bản thường trực, semanticgroup. Đã thống nhất “Chưa xác định đầy đủ”, thêm Toàn tiệm/giải thíchdistinctlocation, detailsCách tính, role=group và bỏ dash cảnh báo trên thẻ sạch. Không tự chấm lại thành điểm rendered sau sửa.

B xác nhận CSS DataTable nowrap thắng normal do thứ tự CSS; sửa riêng cột trang mới bằng `whitespace-normal!`, không đổi DataTable chung; bảng1024/1440 đã quan sát có xuống dòng. Audit/polish source và CUA nêu trên không thay thế WCAG/screenreader hoặc hiệu năng tải lớn. Detector unavailable vì CLAUDE.md cấm launcher/binary/scripts, không phải0finding. Không overlay hoặc detectorJSON. Snapshot của review được lưu tại tài liệu này; Questions skipped: approved implementation, findings đã sửa trong phạm vi duyệt.

Dashboard ArtifactData chưa cập nhật vì phiên này không có công cụ đó. Không tự triển khai module tiếp theo trước khi hoàn tất bàn giao PR này.


Xác nhận sau merge 09/12/2026: PR #30 đã merge ac860511a8f3469ed7cd994b05c3805699f6a7f2; PR #31 đã merge vào develop 7fede8786a29fcef629c34cfd081d658f15608c4. CI push/pull_request head7a86f28 đều success. Local develop fast-forward; giữ nguyên Not run/giới hạn UI, không suy pass từ merge. Thay đổi package-lock.json cục bộ được giữ nguyên. Chuẩn bị nhánh tài liệu docs/report-loss-test-plan cho bước kế tiếp; chưa code module Tổn thất. Dashboard online chưa cập nhật vì không có ArtifactData.
