# Report

### 30/11/2026 – Tổng quan hôm nay (UC-10, SC-05)

Nhánh `feature/report-overview` tách từ `develop` sau bản phát hành v0.3.0. [PR #22](https://github.com/lhknguyen15/FoMart/pull/22) về `develop`, commit triển khai `47ec800`; người dùng tự merge. Đây là phần Tổng quan của UC-10, chưa phải toàn bộ báo cáo SC-14.

**Thư mục mới**

- `backend/FoMart.Application/DTO/Report/`, `Services/Report/`, `backend/FoMart.Api/Controllers/Report/`: hiện thực area Report đã có trong danh sách đóng CLAUDE.md.
- `frontend/src/features/report/hooks/`, `pages/`: query và màn hình Tổng quan theo area report đã quy định.

**File mới**

| Project | Đường dẫn | Vai trò |
| --- | --- | --- |
| Application | `DTO/Report/ReportModels.cs` | DTO Tổng quan, doanh thu, công việc và projection SQL |
| Application | `DTO/Report/ReportResponseMessageDTO.cs` | Thông báo tiếng Việt |
| Application | `Interfaces/Repositories/IReportRepository.cs` | Hợp đồng truy vấn tổng hợp |
| Application | `Services/Report/ReportService.cs` | Ngày Việt Nam, ngưỡng cảnh báo, trả envelope |
| Infrastructure | `Repositories/ReportRepository.cs` | Một câu SQL tổng hợp, không tải toàn bộ hóa đơn về bộ nhớ |
| Api | `Controllers/Report/ReportController.cs` | `GET /api/reports/overview`, quyền owner |
| Frontend | `frontend/src/api/report.ts` | Kiểu phản hồi và request qua client chung |
| Frontend | `frontend/src/features/report/hooks/useReport.ts` | TanStack Query, chỉ owner, làm mới mỗi phút |
| Frontend | `frontend/src/features/report/pages/OverviewPage.tsx` | Doanh thu, việc cần xử lý, tải/lỗi/rỗng/thử lại |
| Docs | `docs/module-notes/report.md` | Ghi chú triển khai, kiểm thử và giới hạn |

**File sửa**

| Đường dẫn | Thay đổi |
| --- | --- |
| `backend/FoMart.Application/Interfaces/UnitOfWork/IUnitOfWork.cs` | Thêm ReportRepository |
| `backend/FoMart.Infrastructure/UnitOfWork/UnitOfWork.cs` | Khởi tạo repository theo nhu cầu |
| `backend/FoMart.Api/Program.cs` | Đăng ký ReportService |
| `frontend/src/app/router.tsx` | Route `/tong-quan` tải lười |
| `frontend/src/app/AppNav.tsx`, `AppLayout.tsx` | Lối vào chỉ owner: menu bên và thanh đầu trang điện thoại |
| `frontend/src/features/inventory/pages/StockListPage.tsx` | Bộ lọc stockFilter từ URL, giữ đúng khi Back/Forward |
| `frontend/src/features/inventory/pages/StockExpiryPage.tsx` | Bộ lọc expiry từ URL |
| `frontend/src/features/inventory/pages/DisposalListPage.tsx`, `StockCountListPage.tsx` | Bộ lọc status từ URL |
| `frontend/src/features/sales/pages/SaleListPage.tsx` | status/scope từ URL, chọn Mọi ngày để phân trang toàn bộ hóa đơn chờ |
| `frontend/src/features/sales/hooks/useSales.ts` | Bán/xác nhận/hủy làm cũ Tổng quan |
| `frontend/src/features/purchasing/hooks/useGoodsReceipts.ts` | Hoàn tất/hủy nhập làm cũ Tổng quan |
| `frontend/src/features/inventory/hooks/useDisposals.ts`, `useStockCounts.ts` | Đổi phiếu làm cũ Tổng quan |
| `frontend/src/features/catalog/hooks/useProducts.ts` | Tạo sản phẩm làm cũ Tổng quan vì mức tồn tối thiểu |
| `docs/spec.md` | Quy ước ngày nhận tiền, hủy, phạm vi và bộ đếm |
| `DESIGN.md` | Mô tả lối vào Tổng quan trên điện thoại |
| `README.md`, `docs/release-v0.3.0.md` | Xác nhận v0.3.0 đã phát hành thực tế, giữ nhãn ảnh v0.2.0 |
| `CLAUDE.md` | Cập nhật tiến độ, phạm vi Report và bước tiếp theo |

**File xóa / database:** không có; không đổi schema, không scaffold.

**Quyết định nghiệp vụ/kỹ thuật**

- Doanh thu dựa `paid_at` trong ngày Việt Nam, đầu ngày bao gồm, đầu ngày kế không bao gồm; `paid` mới cộng tiền/số hóa đơn. Hóa đơn tạo ngày trước nhận tiền hôm nay vẫn được tính. Hủy sau đó điều chỉnh ngày nhận tiền gốc, không phải dòng tiền hoàn vào ngày hủy. Hóa đơn bỏ khi còn chờ không có `paid_at`, không tăng số đã thanh toán rồi hủy.
- Các công việc là trạng thái hiện tại trên toàn tiệm; lô/vị trí chỉ tính tồn dương. Hạn hôm nay thuộc sắp hết, hạn đúng ngày cảnh báo trên không thuộc. Tồn sản phẩm cộng mọi vị trí; bộ đếm cùng phạm vi bộ lọc Tồn kho (kể cả ngừng bán).
- SQL một statement trên database có READ_COMMITTED_SNAPSHOT, các bộ đếm cùng snapshot; cài đặt số ngày cảnh báo đọc trước đó. Giá trị tiền BIGINT/long. Không sửa stock/stock_moves khi đọc báo cáo.
- Bán hàng vẫn là route mặc định. Tổng quan chỉ owner; nhân viên không có menu, hook bị tắt và server trả 403. Mỗi phút làm mới khi đang xem, không polling nền tab ẩn theo mặc định TanStack Query; các nghiệp vụ liên quan invalidate cache.
- Không có index mới cho paid_at ở bước này; chưa thử tải khối lượng lớn. Sẽ đo trước khi thêm migration tối ưu.

**Critique → audit → polish (chỉ mã nguồn)**

- Hai đánh giá độc lập theo Impeccable: A xem UX/heuristics; B kiểm tra kỹ thuật, quyền, dữ liệu và markup. Không dùng launcher/detector vì repo cấm binary/scripts. Không kiểm tra trình duyệt vì chưa có yêu cầu UI; không có screenshot hoặc chứng nhận tương phản/responsive bằng render. Không tạo snapshot bằng launcher.
- Sửa phát hiện chính: bộ đếm hóa đơn chờ toàn tiệm ban đầu dẫn tới trang bán hàng chỉ có 20 mục. Đã chuyển sang `/hoa-don?status=pending_payment&scope=all`, có phân trang, hỗ trợ bộ lọc URL và Mọi ngày. Kiểm thử 21 hóa đơn từ ngày trước xác nhận đủ hai trang.
- Polish: chỉ hiện việc có số lượng > 0, thông báo khi không có việc; công việc đặt trước doanh thu trên điện thoại; nhấn mạnh tổng doanh thu; vùng status đọc kết quả làm mới thủ công; focus và vùng chạm theo token hiện có. Không thay đổi sidebar 1024–1279px đã có.
- Questions skipped: yêu cầu đã cho phép triển khai tự chủ; áp dụng các sửa chữa cụ thể trong phạm vi module.

**Kiểm thử**

- `dotnet build backend/FoMart.slnx --no-restore`: 0 lỗi, 0 cảnh báo.
- `npm run build`, `npm run lint` trong frontend: qua. Cảnh báo chunk chính khoảng 567 kB vẫn còn từ khung bán hàng; Tổng quan tải lười.
- 45 assertions qua HTTP trên database riêng `FoMart_OverviewTest_20261130`: 38 kiểm tra chính và 7 kiểm tra hàng đợi >20. Bao gồm 401/403, ngày Việt Nam/UTC Z, rỗng, tiền >32-bit, tiền mặt/chuyển khoản, tạo hôm trước nhận hôm nay, hủy, mốc đầu/cuối ngày, pending mọi ngày, min_stock bằng/vượt ngưỡng, tồn âm/needs_count, hạn hôm nay/cận ngưỡng, duyệt xuất hủy, gửi/hủy kiểm kê, đối chiếu các danh sách và tổng hạn dùng.
- `GET /api/stock/ledger-check` trả `[]` sau các nghiệp vụ kho. Fixture chỉ đổi thời gian hóa đơn trong database tạm; tồn được tạo qua API, không ghi trực tiếp stock/stock_moves.
- Lần đầu script fixture gặp SQL QUOTED_IDENTIFIER OFF; đã thêm sqlcmd `-I`, đặt lại database tạm rồi chạy lại thành công. Không phải lỗi API.
- Script kiểm thử nằm trong TEMP, chưa phải bộ test CI trong repo. `git diff --check` qua.

**Thử lại**

Chạy API/frontend theo README, đăng nhập chủ tiệm, mở `/tong-quan`; hoặc Swagger Authorize rồi gọi `GET /api/reports/overview`. Thử bán tiền mặt, xác nhận chuyển khoản, hủy hóa đơn; kiểm tra tổng và đi vào các việc cần xử lý. Cần kiểm tra trực quan/điện thoại thật riêng khi được yêu cầu.

**Giới hạn / tiếp theo**

- Chưa có báo cáo chọn khoảng ngày, lãi gộp, doanh thu ca nhân viên, đặt hàng hoặc Excel. Bước tính năng tiếp theo: báo cáo doanh thu theo khoảng ngày (SC-14), tiếp tục cùng quy ước nhận tiền/hủy đã ghi trong spec.
- Dashboard claude.ai chưa cập nhật: không có công cụ ArtifactData trong phiên này.
- Người dùng xem PR và tự merge vào develop; chưa phát hành module này lên main.
- Đã dừng API kiểm thử cổng 5337 và xóa riêng database tạm `FoMart_OverviewTest_20261130`; giữ nguyên database FoMart và container SQL Server.

### 30/11/2026 – Báo cáo doanh thu theo khoảng ngày (UC-10, SC-14)

Tổng quan đã merge vào develop qua PR #22 (`11ae2dc`). Nhánh mới `feature/report-revenue` tách từ commit đó; [PR #23](https://github.com/lhknguyen15/FoMart/pull/23) về develop, commit triển khai `f591d82`, đã push và chờ người dùng merge. Đây là phần doanh thu của SC-14, chưa gồm lãi gộp, các báo cáo khác hoặc Excel.

**Thư mục mới**

- `frontend/src/features/report/schemas/`: schema form khoảng ngày, thuộc cây `features/<mảng>/schemas` đã có trong CLAUDE.md. Không có thư mục backend mới.

**File mới**

| Đường dẫn | Vai trò |
| --- | --- |
| `frontend/src/features/report/pages/RevenuePage.tsx` | Khoảng ngày, preset, tóm tắt, bảng/thẻ theo ngày và người lập |
| `frontend/src/features/report/schemas/revenueSchema.ts` | Zod kiểm tra ngày thật, thứ tự, không tương lai, tối đa 366 ngày |

**File sửa**

| Project | Đường dẫn | Thay đổi |
| --- | --- | --- |
| Application | `DTO/Report/ReportModels.cs` | Request và DTO tổng, ngày, nhân viên, projection SQL |
| Application | `DTO/Report/ReportResponseMessageDTO.cs` | Thông báo tải và khoảng sai |
| Application | `Interfaces/Repositories/IReportRepository.cs` | Truy vấn aggregate theo khoảng UTC |
| Application | `Services/Report/ReportService.cs` | Validate khoảng, đổi UTC, tạo ngày 0, tổng theo ngày/nhân viên |
| Infrastructure | `Repositories/ReportRepository.cs` | Một statement nhóm theo ngày Việt Nam/người lập/hình thức |
| Api | `Controllers/Report/ReportController.cs` | GET `/api/reports/revenue`, owner, 200/400/401/403 |
| Frontend | `frontend/src/api/report.ts` | Kiểu DTO và request qua client chung |
| Frontend | `frontend/src/features/report/hooks/useReport.ts` | Query key có from/to, chỉ owner, không placeholder khoảng cũ |
| Frontend | `frontend/src/features/report/pages/OverviewPage.tsx` | Liên kết Báo cáo doanh thu, dùng được trên điện thoại |
| Frontend | `frontend/src/app/router.tsx`, `AppNav.tsx` | Route tải lười và menu owner với icon ChartLine riêng |
| Docs | `docs/spec.md`, `docs/module-workflows.md` | Quy tắc và sơ đồ báo cáo, không đổi tồn |
| Docs | `README.md`, `CLAUDE.md`, `docs/module-notes/report.md` | Tiến độ Tổng quan đã merge và phạm vi module mới |

**File xóa / schema database:** không có; không migration/scaffold hoặc dependency mới.

**API / quyết định**

- Ví dụ `GET /api/reports/revenue?from=2026-11-01&to=2026-11-30`. Hai ngày bắt buộc, bao gồm cả hai đầu; từ ≤ đến ≤ hôm nay Việt Nam, tối đa 366 ngày. Khoảng sai trả 400, không tự sửa. Chỉ owner.
- Doanh thu dùng `paid_at` trong khoảng UTC đổi từ ngày Việt Nam. Chỉ trạng thái hiện tại paid; chờ/đã hủy loại khỏi cả tiền lẫn số lượng. 0 đồng vẫn là một hóa đơn. Hủy sau đó điều chỉnh ngày nhận tiền gốc như Tổng quan.
- Nhân viên = sales.created_by, kể cả chủ tiệm; không chuyển doanh thu cho người bấm nhận tiền. Join user bằng ID, không lọc is_active; dùng tên tài khoản hiện tại. Người trùng tên vẫn tách ID. Chưa có khái niệm ca làm.
- Một SQL aggregate trên READ_COMMITTED_SNAPSHOT; chỉ tải nhóm ngày/người lập/hình thức, không tải từng hóa đơn. Tổng ngày, nhân viên và khoảng được tính từ cùng kết quả. Các ngày không bán được điền 0; nhân viên không có hóa đơn hợp lệ không hiện. Nhân viên sắp doanh thu giảm dần, tie-break ID tăng.
- Không thêm index paid_at ở bước này, chưa thử tải dữ liệu dài hạn; cần đo trước khi thêm migration tối ưu.
- Form RHF/Zod; khoảng áp dụng trong URL, draft trong form. Preset Hôm nay/7 ngày qua/Tháng này áp dụng ngay và reset draft/lỗi, kể cả chọn lại cùng khoảng. Không giữ dữ liệu của khoảng trước khi đổi query key.
- Các mutation bán/xác nhận/hủy đã invalidate prefix reports từ module Tổng quan, nên báo cáo doanh thu cùng được làm cũ. Có Làm mới và tự tải lại theo mặc định khi focus; chưa polling riêng cho báo cáo lịch sử.
- Ngày chia 31 dòng/trang trong client, tối đa 366 dòng trong response. Chuyển Theo ngày/Theo người lập tránh cuộn qua cả năm mới đến nhân viên. Khoảng rỗng hiện trạng thái riêng, không dựng hàng trăm thẻ 0; API vẫn trả đủ ngày.

**Critique → audit → polish, chỉ source**

- Hai đánh giá độc lập theo Impeccable: A UX/rubric, B kỹ thuật. Không có detector/snapshot launcher vì repo cấm; không browser vì chưa được yêu cầu UI. Không kết luận về rendering, tương phản thực tế hoặc hành vi screen reader.
- Sửa phát hiện: preset cùng khoảng không reset draft RHF → gọi form.reset khi áp dụng; 366 thẻ che phần nhân viên → chuyển cách xem và phân trang 31 ngày; icon doanh thu trùng Hóa đơn ở sidebar hẹp → ChartLine; live status thông báo khoảng và tổng sau tải, retry, refresh hoặc cache hit.
- Audit/polish: nhãn input, lỗi kèm aria-describedby/invalid, vùng trạng thái ổn định, focus theo token, vùng chạm ≥44/48px, bảng có caption và số tabular; dữ liệu rỗng/lỗi/tải/thử lại/phân quyền có trạng thái riêng. Các xác minh này dựa source, không phải thử tương tác trình duyệt.
- Questions skipped: yêu cầu triển khai tự chủ, các sửa nằm trong phạm vi module.

**Kiểm thử**

- Backend build: 0 lỗi, 0 cảnh báo; frontend build và lint qua. Chunk chính khoảng 569 kB vẫn cảnh báo, trang Revenue tải lười. Không chạy lại backend sau các sửa UI/tài liệu vì backend không đổi.
- 54 assertions HTTP trên database riêng `FoMart_RevenueTest_20261130`: 401/403, thiếu/sai ngày, ngày không tồn tại, đảo khoảng, tương lai, 367 ngày bị từ chối/366 được chấp nhận, năm nhuận, zero-fill ngày rỗng, UTC Z, BIGINT, thanh toán khác ngày lập, pending/cancel, ranh giới 00:00 Việt Nam, hóa đơn 0 đồng, nhóm ngày/người lập, toàn bộ các tổng con khớp tổng khoảng và Tổng quan, hủy ngày sau, tài khoản khóa/đổi tên, stock ledger vẫn `[]`.
- 11 assertions chạy trực tiếp schema Zod hiện có: cùng ngày, 366/367 ngày, tương lai, đảo thứ tự, ngày không tồn tại, năm nhuận/không nhuận, rỗng, năm 0 và định dạng không chuẩn. Không thêm package hoặc suite CI; script HTTP nằm TEMP.
- Fixture chỉ sửa paid_at và trạng thái/tên tài khoản trong database tạm; tạo/nhận/hủy hóa đơn qua API. Không đụng database FoMart.
- `git diff --check` qua.

**Giới hạn / tự thử / tiếp theo**

- Đăng nhập owner rồi mở `/bao-cao/doanh-thu` hoặc Swagger Authorize và gọi API ví dụ trên; so tổng với Tổng quan khi chọn Hôm nay. Thử chọn khoảng, preset, chuyển cách xem, phân trang, Back/Forward, tải lại và tài khoản staff. Kiểm tra trực quan/điện thoại thật cần thực hiện riêng khi có yêu cầu.
- Chưa có drill-down hóa đơn theo ngày nhận tiền: trang Hóa đơn đang lọc ngày lập, nên không liên kết sai ngữ nghĩa. Chưa Excel, lãi gộp, filter riêng một nhân viên hoặc doanh thu ca.
- Dashboard online chưa cập nhật vì không có ArtifactData. Chưa phát hành module lên main.
- Sau merge: báo cáo lãi gộp UC-10/SC-14, cần thể hiện rõ phần giá vốn chưa biết do lô tạm/hàng chưa khai báo, tránh gán mặc định là 0.
- Đã dừng API thử cổng 5337 và xóa riêng database tạm `FoMart_RevenueTest_20261130`; database FoMart và container SQL Server giữ nguyên.

### 01/12/2026 – Kế hoạch kiểm thử lãi gộp trước implementation

Đã xác nhận PR #23 merge vào develop tại `2f3ceb4`. Nhánh `docs/report-gross-profit-test-plan`, [PR #24](https://github.com/lhknguyen15/FoMart/pull/24), commit kế hoạch `0c984d6`, chỉ chuẩn bị tài liệu, không có code tính năng/hạ tầng test mới. Theo yêu cầu người dùng: trình bộ test độc lập để duyệt trước, không implement rồi mới tự lập tiêu chí nghiệm thu.

**Thư mục mới / file xóa:** không có.

| Loại | File | Vai trò / thay đổi |
| --- | --- | --- |
| Mới | `docs/gross-profit-test-plan.md` | Phạm vi UC-10/SC-14, D1–D3 chờ duyệt, fixture F1/R và expected tính tay, 30 case API/backend, 20 case frontend/E2E, wireframe, cổng red/green và bằng chứng |
| Sửa | `docs/dev-workflow.md` | Chuyển quy trình sang duyệt test trước code; khóa expected, lưu test trong repo, chạy red trước implementation, green/hồi quy/visual sau đó |
| Sửa | `docs/module-workflows.md` | Liên kết cổng duyệt của module lãi gộp |
| Sửa | `CLAUDE.md` | Ghi yêu cầu kiểm thử trước implementation để các phiên sau tuân theo; cập nhật tiến độ Revenue đã merge |
| Sửa | `docs/module-notes/report.md` | Bản ghi chuẩn bị kế hoạch, chưa nghiệm thu tính năng |

**Các điểm phải duyệt:** D1 thiếu vốn thì lãi đầy đủ NULL, tách phần biết; D2 làm tròn tổng và adjustment giữa các nhóm hay làm tròn từng dòng; D3 tên/nhóm hàng hiện tại vì chưa có snapshot nhóm lúc bán. Không đưa đề xuất này vào spec như quyết định đã chốt.

**Kiểm tra tài liệu:** đối chiếu UC-10, BR-06/07/08/11 và schema để xác định dữ liệu sẵn có; kiểm tra phép cộng fixture và đường dẫn Markdown. Đây không phải thực thi 50 test case: toàn bộ đang Not run, chưa có bằng chứng red/green hay ảnh UI. Không chạy build/API hoặc động đến database vì chỉ sửa tài liệu.

**Tiếp theo:** người dùng duyệt kế hoạch và các lựa chọn; sau đó khóa hợp đồng/expected, chuẩn bị test lưu trong repo và chạy red trước khi implement. Chưa cập nhật dashboard online do không có ArtifactData.
