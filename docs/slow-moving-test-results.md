# Bằng chứng kiểm thử Hàng tồn lâu

03/12/2026. Kế hoạch244f69e/PR#28 được người dùng duyệt qua yêu cầu “Tiếp theo”. Không suy là PR#28 đã merge. Contract và test riêng `e44c67a` trước implementation; status regression `11a141e` trước sửa thông báo. Expected SM-D1…D5/F1/Q/L/K/M/R giữ nguyên.

**Xác nhận ngày 09/12/2026:** PR kế hoạch #28 đã merge `f47a0681050f36a5ad842c60cdd954fe498c6641`, PR triển khai #29 đã merge vào develop `d4873182eb2a27cf95fda9fee0bbea8e3845dc3a`. CI push/PR của head `424e26e` đều success. Đây không phải bằng chứng nghiệm thu thêm UI/E2E; các case Not run và giới hạn dưới đây giữ nguyên. Module mới tiếp theo: kế hoạch Giá trị tồn kho, không backfill các case cũ ở bước này.

## Red → green và hồi quy

- API red hợp lệ:40discover,1pass anonymous fallback/39fail endpoint404. `TestResults/slow-moving-red.log`, `TestResults/slow-moving/red/slow-moving-red.trx`. Trước đó có lỗi compile harness (TimeProvider.System che namespace System) và Docker chưa chạy; không tính các lượt này là red tính năng. Đã sửa compile/khởi động Docker rồi mới lấy red hợp lệ. SM25 mở rộng thao tác kho có red riêng `TestResults/slow-moving-sm25-red.log` và TRX cùng thư mục.
- Component red:16case mới fail thiếu SlowMovingPage,32cũ pass. `TestResults/slow-moving-component-red.log`; Node/jsdom, không browser.
- API green đầu:40/40 pass; `TestResults/slow-moving-green.log`, TRX `TestResults/slow-moving/green/slow-moving-green.trx`. Test HTTP qua pipeline/JWT thật, SQL Server container riêng; TimeProvider chỉ bị thay trong WebApplicationFactory test, production đăng ký System.
- Regression status red:1fail/16skipped theo filter trước sửa (“Đã tải26” trong khi trang có25). `TestResults/slow-moving-status-red.log`. Sau sửa tách số tìm thấy/số hiển thị; không đổi expected.
- Component cuối **51/51 pass**, gồm18executions của module mới và33hồi quy Report/Auth/router. `TestResults/slow-moving-component-final.log`. Một lượt green đầu có1test paging sai timing (đợi request bắt đầu rồi tìm select trước khi response render); sửa await findByLabelText, không đổi assertion/expected hoặc code để né lỗi.
- Frontend build/lint cuối qua, không cảnh báo bundle: `TestResults/slow-moving-build-final.log`, `TestResults/slow-moving-lint-final.log`. Backend green đầu build không cảnh báo.
- Hồi quy backend cuối **113/113 pass, 0 skipped** (40 Hàng tồn lâu +73 Report cũ), build không cảnh báo: `TestResults/slow-moving-final.log`, `TestResults/slow-moving/final/slow-moving-final.trx`. Bao gồm chuyển kho fixture và audit sale_lines. Sau điều chỉnh bọc scalarJSON, SM28 chạy riêng **1/1 pass**: `TestResults/slow-moving-audit-final.log`, `TestResults/slow-moving/final/slow-moving-audit-final.trx`.
- Log/TRX trong TestResults ignored, không commit kết quả tự sinh.

## Phạm vi API/backend thực tế

30case theo plan mở rộng theory thành40executions. F1 N30=8, N31=5, N1=9 đúng thứ tự đã khóa; summary toàn tập, neverNULL, netstockâm, inactive/trùng tên/nhómNULL, cutoffms và ngày VN, paid thaycreated, zero revenue/baseqtyNULL, cash/transfer, future>T/tạiT, K26SP phân trang25/1/0, quantity4000000000.

- Tồn fixture đi qua chứng từ count_adjust +stock_moves; không UPDATE stock/xóa sổ. Mỗi case đảo tồn cũ bằng chứng từ fixture và tạo SP mới, không trộn tồn seed.
- SM25: receipt/count/disposal qua API thật, assert qty4→5→4, idle32 không đổi, ledger-check sạch. Chuyển nội bộ chưa có API trong repo: dựng transfer/transfer_lines +cặp transfer_out/transfer_in cùng transaction; qty4/idle32 giữ nguyên. Đây là kiểm tra biến thể dữ liệu và report, **không phải nghiệm thu một transfer API mới**. Không tự implement module chuyển kho ngoài scope.
- SM26: sale/cancel API thật, paid_at fixture cố định; report loại khi có sale gần đây, xuất hiện lại never với qty3 sau hủy.
- SM28: audit JSON độc lập trước/sau đọc gồm stock_moves, tồn, sales và snapshot sale_lines (qty/base_qty/unit_price/line_total/cost_total/name/unit/product); ledger-check sạch. Dùng scalar JSON đầy đủ, tránh chỉ đọc đoạn đầu FOR JSON.
- SM29: barrier transaction sửa trạng thái sale và ghi thêm stock qua chứng từ. Trước commit chỉAqty1/count1; sau commitAqty4+B/count2; lastPaidAt củaBNULL, không có trạng thái nửa cũ/mới. Không phải load test đồng thời diện rộng.
- SM30: clock cố định qua năm/nhuận, không chỉnh OSclock hoặc thêm config đổi giờ production. Mọi report chụp T một lần.
- Giới hạn metadata: SM14 kiểm tra đổi tên/unit và bỏ nhóm bằng SQL fixture; chưa có case riêng chuyển giữa hai nhóm có tên qua API. Không suy coverage đó từ việc source join đúng.

## UI/component và browser

Component chỉ kiểm tra logic/render DOM; không chứng minh responsive, focus hay accessibility thật. Mapping theo plan:

| Case | Bằng chứng / trạng thái |
| --- | --- |
| SM-UI-01 | Component staff guard/noAPI; API401/403. Staff menu/deep link trong browser Not run |
| SM-UI-02/10/11 | F1mock8SP/count8/2/1/đơn vị/never/âm, empty khácnever: component pass. API F1 độc lập pass. Browser Not run |
| SM-UI-03/04 | Draft/submit/resetpage, preset lặp, Back/Forward bỏ draft không liên quan: component pass; chưa nghiệm thu thao tác thật |
| SM-UI-05/06 | URLinvalid4variants khôngrequest, loading vàlate response không ghi đè: component pass |
| SM-UI-07/08/09 | Refreshcachevisible/disabled, errorfirstretry/nozero, errorrefreshcachelabel: component pass |
| SM-UI-12/13 | Out-of-range về1, size resetpage, refresh co trang tự về1: component pass; KAPI phân trang pass |
| SM-UI-14 | RequireAuth destination stub giữ days/page/pageSize; MemoryRouter history trang thật pass. Không thay browser login/reload/history |
| SM-UI-15/16 | Tên dài/ID/qty4b trong DOM pass; wrap/overflow thực tế chưa kiểm tra |
| SM-UI-17 | Not run các viewport320/390/768/1024/1440 vàzoom200% cho module này |
| SM-UI-18 | Status phân biệt totalCount/items.length component pass; keyboard/screen reader thực tế Not run |
| SM-UI-19 | Not run E2E API→browser→sale/cancel→refresh; không ghép API vàmockUI thành cùng E2E |
| SM-UI-20 | Source lazyroute/menuowner/linkcácbáocáo/4tabmobile, Auth/routerhồiquypass; chưa click đường vào qua browser |

Đã đọc skill Computer Use phiên bản26.1123.92249. Thử liệt kê cửa sổ, chọn cửa sổ có tiêu đề PR FoMart: accessibility trả GitHub nhưng screenshot là cửa sổ khác. Dừng ở quan sát, **không click/nhập/chuyển trang**, không thao tác nội dung ngoài dự án. Lượt này không có automatic-approval rejection mới; giới hạn an toàn được nhận ra trực tiếp từ mismatch, không vượt bằng shell/Playwright. Không khởi động preview/manual review host hoặc tạo tab UI ở lượt này; container API test tự dispose.

## Critique → audit → polish

Theo CLAUDE: Impeccable launcher/detector/scripts không chạy. Context đọc trực tiếp PRODUCT.md/DESIGN.md, kế thừa Operate Report/wireframe duyệt. Hai agent source review độc lập A/B; A hoàn tất trước khi tổng hợpB. Không coi đây là nghiệm thu UI.

- A điểm tạm29/40; P2status dùng total làm số đã tải, P3N draft/apply không rõ, P3ngày thiếu tabular-nums. Đã có regression red status rồi sửa số tổng/số hiển thị; thêm “Đang xem:Nngày”, aria-pressed preset theo Náp dụng và tabularnums ngày desktop/mobile.
- B không phát hiện lỗi production snapshot/clock/sort/paging/BigInt trong source; nêu Audit thiếu sale_lines và SM25thiếu transfer. Đã bổ sung audit/transferfixture, ghi rõ không có APItransfer; giữ giới hạn phương pháp.
- Audit source: native form label/errorassociation/focus classes, status/alert, no placeholder filter cũ, AbortSignal/querykey, page server giới hạn25/50, no money/cost. Build/lint không thay đo contrast/layout/focus thực tế. Questions skipped: review nội bộ phạm vi đã duyệt.

**Chưa nghiệm thu đầy đủ UI/E2E. Giữ PR draft với mapping trên; người dùng tự merge, không tự phát hành main hoặc backfill module cũ.**
