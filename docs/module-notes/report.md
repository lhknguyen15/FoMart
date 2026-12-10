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

### 02/12/2026 – Sửa hai vấn đề từ review UI lãi gộp

Nhánh `feature/report-gross-profit`, UC-10/SC-14, chưa tạo PR. Giữ expected của kế hoạch đã duyệt và ghi riêng kết quả ở `docs/gross-profit-test-results.md`.

- Sửa `frontend/src/features/report/pages/GrossProfitPage.tsx`: hiển thị ngày bản nháp theo dd/mm/yyyy dưới native date picker, liên kết mô tả accessible; không gọi API khi chỉ sửa bản nháp. Native control vẫn theo locale trình duyệt.
- Sửa `frontend/tests/gross-profit.component.test.tsx`: thêm regression ngày xem trước; test fail trước sửa rồi pass. Hồi quy redirect và ghi chú Auth ở `docs/module-notes/auth.md`.
- Sửa `docs/gross-profit-test-results.md`: red/green, kết quả CUA, trạng thái hai lỗi đã sửa và cảnh báo router còn mở. Không có thư mục mới hoặc file xóa trong lượt sửa UI này.
- Xác minh: 15/15 component tests pass; frontend build và lint qua (build có cảnh báo bundle >500 kB). CUA desktop/390 × 824 xác nhận ngày xem trước rõ; đăng nhập lại giữ bộ lọc 29–30/11 và kết quả 61.000đ. Fixture API/SQL riêng đã dừng và dọn; không tác động database FoMart.
- Chưa tuyên bố nghiệm thu toàn bộ module: các giới hạn GP-10/11/30 và browser coverage ghi trong bằng chứng vẫn còn. Cảnh báo HydrateFallback chưa sửa. Dashboard online chưa cập nhật vì không có ArtifactData.

### 02/12/2026 – Triển khai lãi gộp, hạ tầng test và hồi quy sau review

Nhánh `feature/report-gross-profit`, từ develop `1164969`; test/contract red commit `3c3d0c3` có trước implementation. UC-10/SC-14, BR-06/07/08/11. Không migration, không sửa entity scaffold; dùng các area Report đã khai báo. Các thư mục test/CI đã được khai báo trong CLAUDE trước khi tạo ở commit test.

**File mới / sửa của phần implementation:**

| File | Vai trò |
| --- | --- |
| `backend/FoMart.Api/Controllers/Report/ReportController.cs` | GET gross-profit, quyền owner |
| `backend/FoMart.Application/DTO/Report/ReportModels.cs` | DTO tổng/nhóm/adjustment và dòng aggregate nội bộ |
| `backend/FoMart.Application/DTO/Report/ReportResponseMessageDTO.cs` | Thông báo tải lãi gộp |
| `backend/FoMart.Application/Interfaces/Repositories/IReportRepository.cs` | Hợp đồng truy vấn lãi gộp |
| `backend/FoMart.Application/Services/Report/ReportService.cs` | Validate khoảng, aggregate cùng tập dòng, làm tròn/adjustment |
| `backend/FoMart.Infrastructure/Repositories/ReportRepository.cs` | SQL paid_at, snapshot vốn; không nhân dòng khi bán nhiều lô |
| `backend/FoMart.Tests/GrossProfitTests.cs` | Hoàn thiện GP-10/11/30 với API bán/nhập/kiểm kê và snapshot nhóm |
| `backend/FoMart.Tests/GrossProfitReviewHost.cs` (mới) | Host fixture riêng cho review CUA, mặc định skip, không tính là acceptance |
| `frontend/src/features/report/pages/GrossProfitPage.tsx` (mới) | Trang báo cáo, lọc/preset/URL, trạng thái thiếu vốn, bảng/thẻ, phân trang |
| `frontend/src/api/report.ts`, `frontend/src/features/report/hooks/useReport.ts` | Kiểu JSON, API qua client, query theo khoảng và quyền |
| `frontend/src/app/router.tsx`, `frontend/src/app/AppNav.tsx` | Route/menu owner; fallback khi đang tải route |
| `frontend/src/features/report/pages/OverviewPage.tsx`, `RevenuePage.tsx` | Liên kết đến lãi gộp |
| `frontend/src/app/RequireAuth.tsx` | Giữ query/hash khi đăng nhập, ghi chi tiết ở auth.md |
| `frontend/tests/gross-profit.component.test.tsx` | Regression refresh giảm nhóm và ngày xem trước |
| `frontend/tests/report-navigation.component.test.tsx` (mới) | Deep link qua đăng nhập giữ query/hash |
| `frontend/tests/router-startup.component.test.tsx` (mới) | Mở trực tiếp lazy route có loading feedback rồi render trang |
| `frontend/package.json`, `frontend/package-lock.json` | Cập nhật Vitest đã vá và peer test DOM |
| `frontend/vite.config.ts` | Cấu hình loopback HTTP/proxy riêng cho fixture CUA, mặc định dev vẫn HTTPS |
| `.github/workflows/ci.yml` (mới) | API Testcontainers, component tests, build/lint; không chạy browser gián tiếp |
| `docs/spec.md`, `docs/module-workflows.md`, `CLAUDE.md` | Quyết định đã duyệt, workflow và tiến độ thực tế |
| `docs/gross-profit-test-results.md`, `docs/module-notes/auth.md`, `docs/module-notes/report.md` | Bằng chứng, lỗi, coverage và giới hạn |

Không xóa file. Các file test/hợp đồng/fixture nền đã tạo ở commit test có lịch sử riêng, không ghi lại thành implementation có trước test.

**Quyết định:** D1 thiếu vốn thì full cost/profit NULL; D2 cộng chính xác rồi làm tròn cho từng phạm vi, có adjustment; D3 tên/nhóm hiện tại. API ví dụ: `GET /api/reports/gross-profit?from=2026-11-29&to=2026-11-30`, owner JWT. Giao diện `/bao-cao/lai-gop`; tiền snapshot không bị viết lại bởi nhập/kiểm kê sau bán.

**Test và hạn chế:** xem bằng chứng cập nhật tại `docs/gross-profit-test-results.md`. Browser CUA đã xác minh fixture F1, chuyển cách xem, empty, desktop/mobile và login giữ bộ lọc; chưa nghiệm thu mọi viewport/accessibility/E2E. Playwright không chạy do automatic approval review yêu cầu CUA. Frontend build/lint qua nhưng build còn cảnh báo bundle >500 kB; không tăng ngưỡng để che cảnh báo. Chưa backfill module cũ. Dashboard online chưa cập nhật vì không có ArtifactData. Người dùng tự merge PR; chưa phát hành main.

### 02/12/2026 – Bổ sung coverage và khởi tạo router

- Mới `frontend/tests/router-startup.component.test.tsx`: lazy route đang tải có status rồi chuyển sang trang; red trước code, green sau fallback trong `frontend/src/app/router.tsx`. Cả suite 16/16 pass.
- Sửa `backend/FoMart.Tests/GrossProfitTests.cs`: GP-10 allocations thật biết/chưa biết vốn; GP-11 snapshot sau nhập/kiểm kê vốn mới; GP-30 nhóm và adjustment cùng snapshot. Backend 34/34 pass trong container riêng; không đổi expected và không sửa nghiệp vụ module cũ.
- Sửa `frontend/vite.config.ts`: tách React runtime cache riêng, giữ ngưỡng cảnh báo mặc định. Build/lint cuối qua, không cảnh báo chunk >500 kB. Mục giới hạn build ở bản ghi trước là kết quả lịch sử trước tối ưu.
- Kết quả/giới hạn chi tiết trong `docs/gross-profit-test-results.md`. Không tạo thư mục mới hoặc xóa file ở bước này. Chưa tuyên bố toàn bộ E2E/UI đã nghiệm thu.

### 02/12/2026 – Đã push PR nháp #25

[PR #25](https://github.com/lhknguyen15/FoMart/pull/25), nhánh `feature/report-gross-profit` → `develop`. Test/contract red: `3c3d0c3`; implementation và hồi quy UI: `d902040`. Đã push; PR giữ draft vì phần nghiệm thu browser còn thiếu được liệt kê trong bằng chứng, không tự merge. Backend 34/34, component 16/16; build/lint cuối qua không cảnh báo build. CUA production F1 tải đúng; preview/API/container test đã dừng và dọn. Dashboard online chưa cập nhật vì không có ArtifactData.

### 02/12/2026 – Xác nhận merge lãi gộp và lập kế hoạch bán chạy

PR #25 đã được người dùng merge vào develop `b59072638406b1ef8b2b55f6e4ad9b7bd813819d`; CI push/PR của head `0dee88d` thành công. Merge không thay các case UI/E2E chưa kiểm chứng thành pass.

Nhánh mới `docs/report-best-sellers-test-plan`, UC-10/SC-14. Chỉ chuẩn bị tài liệu để duyệt trước implementation; tách bán chạy và tồn lâu thành hai bước. Theo chỉ đạo: làm module mới trước, không backfill toàn bộ module cũ.

| File | Thay đổi |
| --- | --- |
| `docs/best-sellers-test-plan.md` (mới) | BS-D1…D5, F1/K/Q/M/L và expected tính tay, 30 case API/backend, 20 case UI/E2E, wireframe, contract đề xuất, cổng duyệt/red/green |
| `docs/module-workflows.md` | Tiến độ lãi gộp đã merge; liên kết kế hoạch module bán chạy chờ duyệt |
| `CLAUDE.md` | Tiến độ và module kế tiếp, giữ giới hạn nghiệm thu UI cũ |
| `docs/module-notes/report.md` | Lịch sử merge và kế hoạch này |

Không tạo thư mục mới, không xóa file, không code tính năng/migration/test tự động mới. Spec chưa ghi các đề xuất BS-D thành nghiệp vụ đã chốt. Đã đọc UC-10, schema sale_lines, Report và navigation hiện có để xác định dữ liệu/đường vào khả thi; chưa chạy 50 case. Kiểm tra phép cộng fixture/đường dẫn tài liệu, không chạy build/API hay tác động database. Sau khi người dùng duyệt mới khóa contract, commit test và chạy red trước code. Dashboard online chưa cập nhật vì không có ArtifactData.

### 02/12/2026 – Triển khai bán chạy sau duyệt kế hoạch (UC-10/SC-14)

Người dùng yêu cầu tiếp tục sau khi trình PR #26, sau đó xác nhận đã merge. Đã kiểm tra merge vào develop `f6e173dcbd0d1ba7d91d32a9d8e6edcee72e45f3`. Giữ lịch sử: PR chưa merge tại lúc khóa test, không tự merge. Nhánh `feature/report-best-sellers`; expected theo `f721cb1`, contract/test commit riêng `fb5137e` trước implementation; regression refresh commit `16461bd` trước sửa UX.

| File | Thay đổi |
| --- | --- |
| `docs/best-sellers-contract.md` (mới ở commit test) | Contract BS-D1…D5 khóa trước code; chuỗi số nguyên cho tiền/số lượng |
| `backend/FoMart.Tests/BestSellersTests.cs` (mới ở commit test) | 30 case API mở rộng thành 38 executions; F1/K/Q/L, quyền/biên ngày, API nhập/bán đa đơn vị, snapshot/đối soát; bổ sung assertion tie, loại ngày tạo và thao tác kho sau kỳ |
| `frontend/tests/best-sellers.component.test.tsx` (mới ở commit test) | 15 executions về bộ lọc, quyền, tổng, BigInt, response cũ, loading/refresh/error/empty |
| `backend/FoMart.Api/Controllers/Report/ReportController.cs` | Endpoint best-sellers owner-only |
| `backend/FoMart.Application/DTO/Report/ReportModels.cs` | Request/response và row snapshot bán chạy |
| `backend/FoMart.Application/DTO/Report/ReportResponseMessageDTO.cs` | Thông báo thành công/tham số sai |
| `backend/FoMart.Application/Interfaces/Repositories/IReportRepository.cs` | Contract truy vấn best sellers |
| `backend/FoMart.Application/Services/Report/ReportService.cs` | Validate, aggregate, rank, tổng distinct và chuyển chuỗi invariant |
| `backend/FoMart.Infrastructure/Repositories/ReportRepository.cs` | Một SQL snapshot theo hóa đơn/sản phẩm, không join lô/stock_moves |
| `backend/FoMart.Tests/GrossProfitReviewHost.cs` | Chọn fixture best-sellers cho review CUA trong môi trường riêng |
| `frontend/src/api/report.ts` | DTO và API client bán chạy |
| `frontend/src/features/report/hooks/useReport.ts` | Query key đủ khoảng/metric/limit, owner guard |
| `frontend/src/features/report/pages/BestSellersPage.tsx` (mới) | Form ngày, metric/top trong URL, summary, bảng/thẻ, mọi trạng thái cơ bản, BigInt |
| `frontend/src/app/AppNav.tsx`, `frontend/src/app/router.tsx` | Menu owner và lazy route; vẫn 4 tab tác vụ mobile |
| `frontend/src/features/report/pages/OverviewPage.tsx`, `RevenuePage.tsx`, `GrossProfitPage.tsx` | Đường vào báo cáo bán chạy |
| `frontend/tests/report-navigation.component.test.tsx` | Deep link Auth giữ đủ query của cả lãi gộp và bán chạy |
| `docs/best-sellers-test-plan.md`, `docs/spec.md`, `docs/module-workflows.md` | Ghi nhận duyệt/merge, nghiệp vụ đã chốt và tiến độ thực tế |
| `docs/best-sellers-test-results.md` (mới), `docs/module-notes/report.md`, `CLAUDE.md` | Bằng chứng red/green, critique, CUA và giới hạn |

Không tạo thư mục mới, không xóa file, không migration/sửa entity scaffold. API ví dụ owner JWT: `GET /api/reports/best-sellers?from=2026-11-29&to=2026-11-30&metric=quantity&limit=10`. Route `/bao-cao/ban-chay`. Khóa BS-D1…D5: tính theo paid_at ngày Việt Nam; quantity dùng snapshot base_qty, sản phẩm có dòng NULL thì chỉ xếp doanh thu; sản phẩm chưa khai báo không xếp hạng; tiền/qty chuỗi và BigInt; tie chỉ productId ASC; tổng toàn khoảng không phụ thuộc limit. Tên/nhóm/đơn vị là danh mục hiện tại, kể cả inactive. Không đổi contract các báo cáo cũ.

**Kiểm chứng:** red API 1 pass/37 fail endpoint 404; component mới 14 fail thiếu module, 16 cũ pass. Green cuối backend **72/72** (38 bán chạy +34 lãi gộp), component **32/32**. Backend/frontend build không cảnh báo, frontend lint qua. SQL Testcontainers riêng, không dùng DB FoMart. Một lần regression bị DLL lock do review host còn chạy; dừng host rồi chạy lại pass, không đổi expected. Log/TRX tự sinh ignored; chi tiết đường dẫn trong `docs/best-sellers-test-results.md`.

**UI:** Impeccable critique hai reviewer độc lập theo source, audit/polish: sửa refresh có status nhìn thấy (test red trước), phân cấp tổng tiền, wrap nhóm dài, heading ranking. CUA production đã quan sát F1 hai thứ tự, top20/reload/login giữ query/history/empty; viewport 320/390/768/1024/1440, zoom200% một phần. Chưa kiểm chứng đầy đủ keyboard/screen reader, cutoff K/Q/L/tên dài và lỗi mạng qua browser, E2E tạo/nhập/bán/hủy tới báo cáo. Không coi component/API/source review là E2E browser pass. Không chạy Playwright gián tiếp. Review tab đã đóng, preview/API/container fixture đã dừng.

Giữ PR triển khai draft để review và thấy rõ phần nghiệm thu còn thiếu; người dùng tự merge, chưa phát hành main. Chưa backfill module cũ; bước module mới kế tiếp là tồn lâu, cần trình test plan trước code. Dashboard online chưa cập nhật vì không có ArtifactData.

### 02/12/2026 – Đã push PR nháp #27

[PR #27](https://github.com/lhknguyen15/FoMart/pull/27), `feature/report-best-sellers` → `develop`, implementation `7fecc41`, test-first `fb5137e` và refresh regression `16461bd`. Đã push; giữ draft với danh sách UI/E2E chưa nghiệm thu trong PR và bằng chứng. Kết quả local cuối backend 72/72, component 32/32; build/lint sạch. Người dùng tự review/merge, không tự merge hoặc phát hành main.

### 02/12/2026 – Bổ sung nghiệm thu PR #27

- Sửa `backend/FoMart.Tests/BestSellersTests.cs`: thêm `BS11_CurrentNamedCategoryAndBaseUnit`, metadata thay qua API thật; giữ expected BS-D3, tiền/qty snapshot không đổi. Không sửa production code. Hồi quy mới nhất **73/73 pass, 0 skipped**, build không cảnh báo; log/TRX trong `docs/best-sellers-test-results.md`.
- Sửa `docs/best-sellers-test-results.md`, `docs/module-notes/report.md`, `CLAUDE.md`: cập nhật coverage và giới hạn thực tế. Không thêm/xóa file hoặc thư mục.
- CUA đã kiểm tra staff login PIN → deep link bị chặn, desktop menu không có Bán chạy; owner login lại có menu và F1 đúng. UI input gặp indexed geometry lệch (mở nhầm tab Chrome Contact info, đã đóng không thay cài đặt); screenshot không khớp cửa sổ lặp lại. Automatic approval review chặn việc tiếp tục khi target không chắc chắn. Người dùng đã hỗ trợ đưa tab lên trước một lần, kiểm tra quyền hoàn tất; sau đó target lại không khớp nên dừng UI.
- BS-UI-19 đã dựng sản phẩm đa đơn vị, hai phiếu nhập và sale UUIDv7 qua API riêng, expected26/264000; chưa đối chiếu sale mới/hủy-refresh trong browser, vẫn chưa pass E2E. Một lần fixture gửi UUIDv4 bị 400, đã sửa riêng cách sinh UUID. Đã dừng preview/API và dispose container; còn tab FoMart thử nghiệm vì không đóng khi target không an toàn. PR giữ draft. CI head trước đợt này `56942bc` push/PR đều success; head mới kiểm tra riêng sau push.

### 03/12/2026 – Xác nhận merge Bán chạy, kế hoạch test Hàng tồn lâu

Người dùng báo đã merge; đã xác minh GitHub PR #27 merged vào develop `69e040d9d0a4631c9d9e743ff8a1f65e1428137b`, đồng bộ local develop bằng fast-forward. Merge không thay phần UI/E2E chưa nghiệm thu thành pass; không tiếp tục vòng lặp điều khiển browser khi target còn không chắc chắn. Theo chỉ đạo làm hết module mới trước khi quay lại module cũ, bước tiếp là Hàng tồn lâu UC-10/SC-14.

Nhánh `docs/report-slow-moving-test-plan`, chỉ tài liệu, chưa implementation. SM-D1…D5 chờ duyệt: ngày VN hiện tại/N1…365; chưa từng bán vẫn hiển thị nếu tồn dương (có thể hàng mới); net stock mọi lô/vị trí kể cả âm; metadata hiện tại, inactive và phân trang25/50; snapshot nhất quán/qtychuỗi. Điểm không tự chốt: tồn lâu ở đây là không có bán paid trong Nngày, không phải tuổi của lô.

| File | Thay đổi |
| --- | --- |
| `docs/slow-moving-test-plan.md` (mới) | Phạm vi, SM-D1…D5, F1/Q/L/K/M/R và expected viết tay,30case API/20case UI-E2E, contract đề xuất, wireframe và cổng duyệt/red/green |
| `docs/module-workflows.md` | Bán chạy đã merge, link kế hoạch tồn lâu chờ duyệt |
| `docs/best-sellers-test-results.md` | Xác nhận merge, giữ nguyên giới hạn nghiệm thu |
| `CLAUDE.md` | Tiến độ mới nhất, nhánh tài liệu/module tiếp theo |
| `docs/module-notes/report.md` | Lịch sử và phạm vi thay đổi này |

Không thêm thư mục, không xóa file, không sửa spec thành nghiệp vụ đã chốt, không sửa code tính năng/test thực thi hoặc migration. Chỉ đọc schema, stock/report hiện có và spec; kiểm tra cutoff/số lượng/thứ tự fixture và liên kết tài liệu. Chưa chạy 50case, không có red/green cho tồn lâu; không chạy API/build/DB trong nhánh tài liệu. Sau duyệt mới khóa contract/expected, commit test trước implementation. Dashboard online chưa cập nhật vì không có ArtifactData. Người dùng tự merge PR; chưa phát hành main.

[PR #28 – kế hoạch test Hàng tồn lâu](https://github.com/lhknguyen15/FoMart/pull/28) đã mở từ `docs/report-slow-moving-test-plan` vào develop, commit kế hoạch `244f69e`. Chờ người dùng duyệt SM-D1…D5/expected trước test thực thi và implementation; không tự merge. Kiểm tra fixture độc lập cho N30/31/1 lần lượt8/5/9SP và đúng thứ tự; đủ30case API/20case UI, diff --check qua. Không đồng nhất kiểm tra tài liệu với50case pass.

### 03/12/2026 – Khóa test Hàng tồn lâu trước implementation

Người dùng yêu cầu “Tiếp theo” sau PR #28: duyệt SM-D1…D5/expected/wireframe tại244f69e. Không suy là PR #28 đã merge. Nhánh feature/report-slow-moving. Test host WebApplicationFactory với TimeProvider cố định chỉ trong test; không thêm test-clock setting production. Thêm dependency test Microsoft.AspNetCore.Mvc.Testing10.0.14 cùng dải patch ASP.NET hiện có.

File mới: docs/slow-moving-contract.md; backend/FoMart.Tests/SlowMovingFixture.cs; backend/FoMart.Tests/SlowMovingTests.cs; frontend/tests/slow-moving.component.test.tsx. Sửa backend/Directory.Packages.props, backend/FoMart.Tests/FoMart.Tests.csproj (test dependency), docs/slow-moving-test-plan.md (ghi duyệt), docs/module-notes/report.md. Không tạo thư mục mới. Chưa code feature.

Red API hợp lệ:40discover,1pass anonymous/39fail404; TestResults/slow-moving-red.log và slow-moving/red/slow-moving-red.trx. Lượt trước lỗi compile harness rồi Docker chưa chạy, không tính là red tính năng; đã sửa harness/khởi động Docker rồi mới lấy bằng chứng. Component16mới fail thiếu module,32cũ pass; TestResults/slow-moving-component-red.log. Expected không đổi. SM25 đã mở rộng receipt/count/disposal API, chạy red riêng; chuyển kho chưa có API hiện hành, ghi thiếu variant thay vì tự triển khai module cũ. Các case CUA/accessibility/E2E vẫn Not run. Dashboard online chưa cập nhật vì không có ArtifactData.

### 03/12/2026 – Triển khai Hàng tồn lâu sau test-first (UC-10/SC-14)

Nhánh feature/report-slow-moving từ kế hoạch244f69e. Người dùng duyệt qua “Tiếp theo” sau PR#28; contract/test commit e44c67a trước code, status regression11a141e trước sửa. Không tự merge hoặc coi PR#28 đã merge khi chưa xác minh.

| File | Thay đổi |
| --- | --- |
| backend/Directory.Packages.props, backend/FoMart.Tests/FoMart.Tests.csproj | Dependency test Microsoft.AspNetCore.Mvc.Testing10.0.14, quản lý version tập trung |
| backend/FoMart.Tests/SlowMovingFixture.cs (mới ở commit test) | SQL container riêng qua fixture hiện có, WebApplicationFactory/JWT thật, fakeTimeProvider chỉ trong test, chứng từ/stock_moves và audit snapshot |
| backend/FoMart.Tests/SlowMovingTests.cs (mới ở commit test) | 30case mở rộng40executions, F1/cutoff/ngày/quyền/âm/never/paging/BIGINT/read-only/barrier, API nhập/count/disposal/sale-cancel và transferfixture |
| frontend/tests/slow-moving.component.test.tsx (mới ở commit test) | Ban đầu16red; cuối18executions với status/history, filter/cache/error/paging/BigInt/guard |
| frontend/tests/report-navigation.component.test.tsx | Thêm Auth deep link ton-lau đầy đủ query |
| backend/FoMart.Application/DTO/Report/ReportModels.cs | Request/summary/item/report và projection paged snapshot |
| backend/FoMart.Application/DTO/Report/ReportResponseMessageDTO.cs | Thông báo tiếng Việt |
| backend/FoMart.Application/Interfaces/Repositories/IReportRepository.cs | Contract SQL snapshot slow-moving |
| backend/FoMart.Infrastructure/Repositories/ReportRepository.cs | Aggregate stock/lastsale độc lập, cùng CTEstatement counts/trang; sentinel giữ summary trangrỗng |
| backend/FoMart.Application/Services/Report/ReportService.cs | TimeProvider, validate, chụpT/cutoffVN, mapUTCZ/chuỗiqty; không đổi clock report cũ |
| backend/FoMart.Api/Controllers/Report/ReportController.cs, backend/FoMart.Api/Program.cs | Endpoint owner, đăng ký TimeProvider.System production |
| frontend/src/api/report.ts, frontend/src/features/report/hooks/useReport.ts | DTO/client, querykeyN/page/size, AbortSignal/owner guard |
| frontend/src/features/report/pages/SlowMovingPage.tsx (mới) | RHF/ZodN draft, URL/preset/history, summary, DataTable/card, states, phân trang và reset khi refreshco lại, BigInt |
| frontend/src/app/AppNav.tsx, frontend/src/app/router.tsx | Lazyroute/menuowner;4tabmobile |
| frontend/src/features/report/pages/OverviewPage.tsx, RevenuePage.tsx, GrossProfitPage.tsx, BestSellersPage.tsx | Link Tồn lâu theo route có sẵn |
| docs/slow-moving-contract.md (mới ở commit test), docs/slow-moving-test-plan.md | Contract/ghi nhận duyệt, giữ expected244f69e |
| docs/slow-moving-test-results.md (mới), docs/spec.md, docs/module-workflows.md, docs/module-notes/report.md, CLAUDE.md | Bằng chứng, SM-D đã duyệt, workflow và tiến độ |

Không tạo thư mục mới, không xóa file, không migration/entity scaffold. API owner: GET /api/reports/slow-moving?days=30&page=1&pageSize=25. Chỉ tồn ròng dương mọi vị trí và không paid trongNngàyVN đếnT; chưa từng bán giữNULL/kể cảmới; inactive hiện, stockâm cộngròng; sortnever/ngàyVN/ID; qtychuỗiBigInt; summary không cộngkhácđơnvị. Không có tuổi lô/giávốn/Excel/filtervịtrí.

Red API40discover1pass39fail404; red component16failmissingpage32oldpass. Lượt harnesscompile/Dockerdown không tínhred; xử lýhạ tầngtrước red hợp lệ. GreenAPI40/40; hồiquybackend113/113, component51/51, build/lint không cảnhbáobuild. APIclockT cốđịnh khôngbackdoor production. SM25 nhập/count/disposal quaAPI thật, transfer qua chứng từSQLfixture do chưa cóAPI chuyển kho; không tuyên bốđãtestAPItransfer. SM28audit chụp cảsale_lines, SM29barrier tồn+sale trước/saucommit. Metadatachuyểngiữahainhómcótên quaAPI chưa cócase riêng. Xem test-results cho log/TRX/mapping/giới hạn.

Impeccable: khônglauncher/detector/scripts; PRODUCT/DESIGNđọc trực tiếp, Operate kếthừa wireframe. A/Bđộc lập source, A29/40tạm; sửa status tổng/hiểnthị(testredtrước), N draft/applied, aria-pressedpreset, tabular ngày. Bnêu thiếuAudit.sale_lines/transferfixture đã bổsung. Audit/polish source không thaytestUI. Questions skipped: review nội bộ phạmviđãduyệt.

CUA: chọn cửa sổPRFoMart nhưngAXGitHub/screenshotcửasổkhác; dừngquan sát, khôngclick/nhập/tạotab/đổitrang; khôngnewautomaticapprovalrejection ởlượt này. Không khởiđộngpreview/manualhost; viewport/keyboard/screenreader/E2EAPI→browser Notrun. Không chạyPlaywrightqua shell/CI. GiữPRdraft, người dùngtựreview/merge, chưapháthành main/chưabackfillmodulecũ. Dashboardonline chưacậpnhật vì khôngcóArtifactData.

### 03/12/2026 – Đã push PR nháp triển khai #29

[PR #29](https://github.com/lhknguyen15/FoMart/pull/29), feature/report-slow-moving → develop. Test-first e44c67a, status regression11a141e, implementation4b72c80. PR kế hoạch#28 đã xác minh vẫn open/chưamerge tại lúc tạoPR29; người dùng nên review/merge kế hoạch trước. Localbackend113/113 +auditcuối1/1, component51/51, build/lintqua. Giữdraft vì browserviewport/accessibility/E2E chưanghiệmthu; xem mapping test-results. Khôngtựmerge, khôngpháthànhmain.

### 09/12/2026 – Xác nhận merge Hàng tồn lâu, kế hoạch Giá trị tồn kho

Đã xác minh GitHub: PR #28 merge `f47a0681050f36a5ad842c60cdd954fe498c6641`, PR #29 merge vào develop `d4873182eb2a27cf95fda9fee0bbea8e3845dc3a`; CI push/PR head `424e26e` đều success. Đồng bộ local develop bằng fast-forward, không tự merge PR. Giữ nguyên giới hạn CUA/viewport/accessibility/E2E trong slow-moving-test-results; merge không làm case chưa chạy thành pass.

Nhánh `docs/report-inventory-value-test-plan`, chỉ tài liệu cho module Giá trị tồn kho (UC-10/SC-14; BR-01/02/06/07/08/11). Theo thứ tự UC-10, làm Giá trị tồn kho trước Tổn thất/Tỷ lệ ghi nhận/đặt hàng; chưa backfill module cũ.

| File | Thay đổi |
| --- | --- |
| `docs/inventory-value-test-plan.md` (mới) | IV-D1…D5 chờ duyệt; F1/R+/R−/Q/L/L64/K/M/S và expected độc lập; 30 case API/20 case UI-E2E; contract/wireframe/cổng duyệt-red-green |
| `docs/slow-moving-test-results.md` | Xác nhận merge/CI, giữ nguyên Not run |
| `docs/module-workflows.md` | Hàng tồn lâu đã merge, module mới Giá trị tồn kho chờ duyệt |
| `CLAUDE.md` | Tiến độ mới nhất và nhánh tài liệu |
| `docs/module-notes/report.md` | Lịch sử và phạm vi thay đổi này |

Đề xuất cần duyệt: định giá mọi stock row khác 0 có dấu theo lot.unit_cost; giữ netqty0/inactive/hết hạn; thiếu vốn làm fullvalueNULL, tách knownValue; round decimal sau cộng và adjustment toàn bộ nhóm; xem product/location/category với paging25/50 và một snapshot; tiền/qty chuỗi/BigInt, gồm tiền vượt Int64. Không tổng qty khác đơn vị. Đây là tồn theo sổ hiện tại, không giá bán/tuổi lô/tồn lịch sử.

Không tạo thư mục mới, không xóa file, không sửa spec thành nghiệp vụ đã chốt, không code/test thực thi/migration hoặc tác động DB. Đọc schema/stock/MoneyRules và quy ước Report để xác định khả thi; kiểm tra phép tính F1/rounding/số lớn và cấu trúc 30/20 case. Đây không phải 50 test pass; tất cả case mới vẫn Not run. Sau khi người dùng duyệt mới khóa contract, commit test rồi chạy red trước code. Dashboard online chưa cập nhật vì không có ArtifactData. Người dùng tự review/merge; chưa phát hành main.

[PR #30 – kế hoạch Giá trị tồn kho](https://github.com/lhknguyen15/FoMart/pull/30) đã mở từ `docs/report-inventory-value-test-plan` vào develop, commit kế hoạch `1daf01e`. Chờ người dùng duyệt IV-D1…D5/expected/wireframe trước test thực thi và implementation. Đã kiểm tra F1/chuỗi số lớn và cấu trúc30/20case; không báo50test pass. Không tự merge.

## 09/12/2026 – Triển khai Giá trị tồn kho sau duyệt

Đã push và mở [draft PR #31](https://github.com/lhknguyen15/FoMart/pull/31) vào develop; người dùng tự review/merge. PR kế hoạch #30 vẫn mở tại lần xác minh. Giữ diff metadata dev/devOptional ở frontend/package-lock.json ngoài commit module, không đổi/xóa thay đổi đó.

Người dùng duyệt “Hãy thực hiện”, khóa IV-D1…D5/fixture/expected/wireframe tại `72810e3`. Test riêng `d78f26d`, nav `7dc84d2`, bổ sung `d8065d4`/`8142ac8`; implementation `3efee9f`. Nhánh `feature/report-inventory-value`, PR vào develop để người dùng merge; PR kế hoạch #30 còn mở tại lần xác minh. Không tự merge.

| File mới/sửa | Vai trò |
| --- | --- |
| `backend/FoMart.Application/DTO/Report/ReportModels.cs` | Request/totals/item/report và aggregate row InventoryValue |
| `backend/FoMart.Application/Interfaces/Repositories/IReportRepository.cs` | Contract query snapshot |
| `backend/FoMart.Infrastructure/Repositories/ReportRepository.cs` | Một statement aggregate nhóm và toàn tiệm; distinct theo scope; giữ empty |
| `backend/FoMart.Application/Services/Report/ReportService.cs` | Validate, chụpT1lần, rounding/adjustment toàn bộ nhóm trước paging, tiền chuỗi |
| `backend/FoMart.Api/Controllers/Report/ReportController.cs` | Endpoint inventory-value chỉ owner |
| `backend/FoMart.Domain/Rules/MoneyRules.cs` | RoundDong trả decimal; ToDong cũ dùng cùng helper, giữ contract |
| `backend/FoMart.Tests/InventoryValueFixture.cs` (mới) | Container riêng, F1/moves/countdocs/lotcost/null fixture |
| `backend/FoMart.Tests/InventoryValueTests.cs` (mới) | 30case thành43executions, expected độc lập |
| `backend/FoMart.Tests/InventoryValueReviewHost.cs` (mới) | Manual CUA host với stopfile/timeout/dispose, không browser automation |
| `backend/FoMart.Tests/SlowMovingFixture.cs` | Reuse HTTP harness với endpoint mặc định giữ cũ; count clock; khai báo collection host |
| `backend/FoMart.Tests/SlowMovingTests.cs` | Collection chạy host tuần tự để tránh Serilog static conflict, không đổi expected |
| `frontend/src/api/report.ts` | Contract/client tiền/qty chuỗi |
| `frontend/src/features/report/hooks/useReport.ts` | Owner guard/querykey theo3tham số/AbortSignal |
| `frontend/src/features/report/pages/InventoryValuePage.tsx` (mới) | Tổng/NULL/known/âm,3view, URL/paging/refresh/error/cache, bảng/thẻ/BigInt |
| `frontend/src/app/router.tsx`, `frontend/src/app/AppNav.tsx` | Lazy route, owner sidebar, giữ4tabmobile |
| `frontend/src/features/report/pages/OverviewPage.tsx`, `RevenuePage.tsx`, `GrossProfitPage.tsx`, `BestSellersPage.tsx`, `SlowMovingPage.tsx` | Đường vào Giá trị tồn trên các trang báo cáo |
| `frontend/tests/inventory-value.component.test.tsx` (mới), `inventory-value-navigation.component.test.tsx` (mới) | 21component +3menu/tab executions |
| `frontend/tests/report-navigation.component.test.tsx` | Auth return giữ query valuation |
| `docs/inventory-value-test-plan.md` | Ghi duyệt/khóa, giữ lịch sử expected trước code |
| `docs/inventory-value-test-results.md` (mới) | Red/green,156backend/76frontend, CUA/E2E, reviewA/B và Notrun |
| `docs/spec.md`, `docs/module-workflows.md`, `CLAUDE.md`, `docs/module-notes/report.md` | Quy tắc đã duyệt, workflow, tiến độ và lịch sử file |

API lấy dòng stock khác0 và cost lô có dấu, không join chứng từ; vốnNULL làm fullvalueNULL kể cả unknownqty bù0, cost0 là biết. Giữ inactive/expiry/net0. Query trả các scope đã aggregate cùng summary trong1statement RCSI; không tải lịch sử. Service round bằng MoneyRules trên tất cả nhóm rồi paging; adjustment đổi theo view nhưng không theo trang. Phù hợp quy mô300–1.000mã, cần đo lại nếu tăng quy mô nhóm lớn. Không ép tiền qua long/double; productqty SUMBIGINT, nhóm khác không cộng qty khác đơn vị. Không schema/migration/scaffold mới, không thư mục mới/xóa file.

Đã sửa lỗi empty500, select mất khi tải, semantic group và CSS nowrap thắng normal; override chỉ trang mới bằng whitespace-normal!, giữ DataTable chung. Host test song song xung đột bootstrap Serilog static, đưa hai lớp HTTP host vào cùng collection; không sửa logger production. Expected giữ nguyên.

Kết quả cuối156/156backend,76/76frontend, build/lint qua không warning. CUA native xác nhận F1 cả3view, responsive320/390/768/1024/1440×844, zoom200%, keyboardTab/Space. E2E cùng database riêng:6902→receipt3×100→7202→sale1→7102→cancel→7202, qty3→2→3, ledger0violation. Chưa screenreader/điện thoại thật hoặc mọi tổ hợp fixture/viewport/browser lỗi/paging26SP. Xem test-results để không suy các case chưa chạy thành pass. Manualhost1pass chỉ xác nhận phục vụ/dọn, không cộng vào156.

Áp dụng Impeccable và computer-use theo giới hạn repo: context/detector không chạy do cấm launcher/binary/scripts; đọc PRODUCT/DESIGN trực tiếp, reviewA/B cô lập, sửa findings rồi kiểm tra bằng CUA. Lần đầu auto-review từ chối ClickUp; không bypass, sau người dùng cho chạy lại localhost mới kiểm tra. Console có thông báo listener không có stack app, chưa kết luận nguồn. Tabtest/zoom/server/container riêng đã dọn, không sửa dữ liệu người dùng. Dashboardonline chưa cập nhật vì thiếu ArtifactData. Modulemới kếtiếp Tổn thất cần testplan duyệt, không backfill modulecũ.


Xác nhận sau merge 09/12/2026: PR #30 đã merge ac860511a8f3469ed7cd994b05c3805699f6a7f2; PR #31 đã merge vào develop 7fede8786a29fcef629c34cfd081d658f15608c4. CI push/pull_request head7a86f28 đều success. Local develop fast-forward; giữ nguyên Not run/giới hạn UI, không suy pass từ merge. Thay đổi package-lock.json cục bộ được giữ nguyên. Chuẩn bị nhánh tài liệu docs/report-loss-test-plan cho bước kế tiếp; chưa code module Tổn thất. Dashboard online chưa cập nhật vì không có ArtifactData.

## 09/12/2026 – Kế hoạch Tổn thất trước triển khai

Nhánh docs/report-loss-test-plan, tách từ develop7fede87 sau xác minh PR30/31 merge. Theo yêu cầu “Hãy thực hiện” cho bước lập test plan đã nêu, chỉ chuẩn bị tài liệu để duyệt; không suy là đã duyệt LS-D1…D5 mới.

Files: docs/loss-test-plan.md (mới: phạm vi,5quyếtđịnh, expected tính độc lập,30caseAPI/20caseUI, contract/wireframe và cổngduyệt); docs/module-workflows.md và CLAUDE.md (trạng thái chờduyệt); docs/module-notes/report.md (lịch sử này). Mang theo ghi nhận merge của PR30/31 ở docs/inventory-value-test-results.md từ bước trước. Không đổi spec nghiệp vụ, API/UI/schema, không tạo thư mục mới/xóa file, không đưa package-lock.json cục bộ vào commit.

Phát hiện từ ADR-0005/CountService/CountLotNormalizer: count_adjust cùng dòng chứa cả primary diff và cặp bù lô âm tổngqty0. Cộng mọi move âm hoặc định giá netcost tùy ý có thể biến loss100 thành400 hoặc làm phần đã biết thành chưa biết. Đề xuất snapshot cost/lượng của primary allocation trước normalize trong transaction duyệt; cần migration bảng count_loss_snapshots, bất biến theo dòng, không sửa scaffold/migration cũ. Lịch sử sạch chỉ moves âm tổngqty=diff dùng snapshot stock_moves.unit_cost; lịch sử mixed/missing/mismatch hiển thị fullNULL/known0/unattributed, không backfill/đoán theoID. Đây là đề xuất cần người dùng duyệt, không phải nghiệp vụ đã áp dụng.

Các quyết định khác: disposal approved +count loss/unknown/other âm; loại unrecorded_sale/diff0/dương/pending; ghi theo ngày duyệt VN; owner only; tiền decimal/string/BigInt vượtInt64; nhóm reason (tách nguồn), product hoặc location, paging25/50, roundscope/adjustment toàn nhóm, một snapshot đọc. F1known7702/fullNULL,9lines/7docs/5SP,reasonadjust−1,product/locationadjust0; fixture normalize100vs400 và lịch sử không đủ căn cứ là cổng quan trọng.

Đã đối chiếu source/schema/ADR và kiểm tra số học riêng; tất cả case mới Not run, không tuyên bố50testpass. Không chạy container/API/browser hoặc test thực thi module này. UI kế thừa DESIGN/Operate và Report hiện có, đề xuất wireframe/states/viewport/accessibility/E2E để duyệt trước code. Chỉ sau duyệt mới chốt ADR/schema/contract, commit test và chạy red hợp lệ. Dashboard ArtifactData không có công cụ nên chưa cập nhật. Người dùng tự review/merge.

Đã mở PR #32 – kế hoạch kiểm thử Tổn thất: https://github.com/lhknguyen15/FoMart/pull/32, commit kế hoạch 2a497ba. Chờ duyệt LS-D1…D5/expected/contract/wireframe, nhất là snapshot primary và lịch sử ambiguous; chưa test thực thi/code/migration. Người dùng tự merge.

## 09/12/2026 — Triển khai Tổn thất sau duyệt

Người dùng duyệt “Tiếp tục thực hiện”, khóa LS-D1…D5/expected/contract/wireframe tại `078bba6`; đã xác minh PR kế hoạch #32 merge `0509328`. Nhánh `feature/report-loss`, implementation `b975cc1`, [draft PR #33](https://github.com/lhknguyen15/FoMart/pull/33) vào develop. Các đoạn chờ duyệt bên trên là lịch sử. Người dùng tự review/merge PR triển khai, không phát hành main trong bước này.

| File mới/sửa | Vai trò |
| --- | --- |
| `backend/FoMart.Tests/LossFixture.cs` (mới) | Container riêng, F1 và chứng từ/moves/snapshot legacy, clock/audit/HTTP harness |
| `backend/FoMart.Tests/LossTests.cs` (mới) | Oracle độc lập, quyền/NULL/rounding/BigInt/paging, primary trước normalize, rollback/retry/quyền schema, barrier approval thật |
| `backend/FoMart.Tests/LossReviewHost.cs` (mới) | Manual CUA host có timeout/stopfile/dispose, không điều khiển browser |
| `frontend/tests/loss.component.test.tsx` (mới) | 26 executions: owner/menu4tabs, ngày draft/applied, URL/query/cache/error/empty, nhóm/paging/history/BigInt/semantics và cảnh báo counts reason |
| `frontend/tests/report-navigation.component.test.tsx` | Deep link tổn thất qua đăng nhập giữ range/group/page/size |
| `database/migrations/V005__count_primary_loss_snapshots.sql` (mới) | PK/FK/CHECK primary snapshot, app SELECT/INSERT và DENY UPDATE/DELETE, không backfill |
| `backend/FoMart.Application/Interfaces/Repositories/IStockCountRepository.cs` | Contract ghi snapshot primary |
| `backend/FoMart.Infrastructure/Repositories/StockCountRepository.cs` | SQL insert snapshot, bắt buộc transaction |
| `backend/FoMart.Application/Services/Inventory/StockCountService.cs` | Chụp lượng/vốn primary trước normalize trong transaction duyệt mọi diff âm |
| `backend/FoMart.Application/DTO/Report/ReportModels.cs` | Loss request/totals/source/item/report và aggregate row, tiền/qty chuỗi |
| `backend/FoMart.Application/DTO/Report/ReportResponseMessageDTO.cs` | Thông báo tải/validation tiếng Việt |
| `backend/FoMart.Application/Interfaces/Repositories/IReportRepository.cs` | Contract một snapshot đọc loss |
| `backend/FoMart.Infrastructure/Repositories/ReportRepository.cs` | Một statement aggregate eligible lines/moves, snapshot/legacy validity và metadata |
| `backend/FoMart.Application/Services/Report/ReportService.cs` | VN ngày duyệt/T một lần, grouping/distinct/roundscope/adjustment trước paging, NULL/string |
| `backend/FoMart.Api/Controllers/Report/ReportController.cs` | GET/api/reports/loss chỉ owner |
| `frontend/src/api/report.ts` | Loss contract/client tiền/qty chuỗi |
| `frontend/src/features/report/hooks/useReport.ts` | Owner guard, query key đủ tham số, AbortSignal |
| `frontend/src/features/report/pages/LossPage.tsx` (mới) | Form/3view, tổng/phân nguồn/thiếu vốn/thiếu căn cứ, bảng/thẻ, URL/paging/cache/refetch/BigInt |
| `frontend/src/app/router.tsx`, `frontend/src/app/AppNav.tsx` | Lazy route và owner sidebar, giữ4tabmobile |
| `frontend/src/features/report/pages/OverviewPage.tsx`, `RevenuePage.tsx`, `GrossProfitPage.tsx`, `BestSellersPage.tsx`, `SlowMovingPage.tsx`, `InventoryValuePage.tsx` | Đường vào Tổn thất trên các báo cáo |
| `docs/adr/0006-count-primary-loss-snapshots.md` (mới) | Quyết định đã duyệt, primary/normalize và lịch sử thiếu căn cứ |
| `docs/loss-test-plan.md`, `docs/loss-test-results.md` (mới) | Ghi duyệt/merge và bằng chứng red/green/CUA/review, mapping và giới hạn |
| `docs/spec.md`, `docs/database.md`, `database/README.md`, `README.md` | Quy tắc đã duyệt, V005/quyền/upgrade, liên kết tài liệu |
| `docs/module-workflows.md`, `CLAUDE.md`, `docs/module-notes/report.md` | Workflow, tiến độ, lịch sử file và bước kế tiếp |

Test commit riêng `7e5cf67`/`084b7d6`: red hợp lệ API47fail/1pass, UI23fail/2pass trước code. Bổ sung `3438840`, `0e096a3` (cảnh báo reason red trước sửa), `4f376d1`, `350cefc` theo review; không sửa expected theo implementation. Chi tiết số lần chạy/log và lỗi harness đã sửa ở test-results, không coi Docker/DLL lock/SQL fixture sai là red nghiệp vụ.

Kết quả cuối216/216 backend (60 Loss +156 hồi quy),103/103 frontend, build/lint đạt. Barrier approval thật trong transaction và rollback/quyền snapshot đã xác nhận runtime. Query lấy aggregate theo nguồn/chứng từ/sản phẩm/vị trí/lý do trong một statement RCSI; service dựng summary/nguồn/nhóm từ cùng kết quả rồi paging. Snapshot hợp lệ khớp absdiff là nguồn giá vốn phần mất thực; legacy sạch mới dùng move.unit_cost. Mixed/missing/mismatch hoặc snapshot sai: known0/fullNULL/unknownqty toàn dòng, unattributed riêng. Không dùng lotcost hiện tại, không backfill. Chỉ product có qty, counts distinct theo scope; round decimal một lần từng scope và adjustment mọi nhóm. Không đổi thuật toán phân lô/cân bằng hoặc response Count. Không tạo thư mục mới, không sửa scaffold/migration cũ, không áp V005 vào database người dùng.

CUA native Chrome xác nhận fixture7702/NULL, nguồn4501/3201, ba view và adjustment−1/0; các vùng được kiểm ở320/390/768/1024/1440×844. E2E cùng DB test: receipt5×100 → disposalpending7702 → approve7902 → UI Làm mới7902, ledger0. Count normalize100 có API test, chưa ghép riêng chuỗi đó qua browser. Zoom200%, screen reader, keyboard đầy đủ và nhiều trạng thái lỗi/paging browser chưa nghiệm thu; giữ PR draft. Không suy mọi tổ hợp viewport/view đều pass.

Impeccable source review A rồi B cô lập theo skill; sửa cảnh báo counts ở reason, copy rõ và nút submit chính, thêm hồi quy primary0/NULL/mismatch/concurrency. Không chạy launcher/scripts/detector theo CLAUDE, không báo detector0finding. Auto-review từng từ chối đọc cửa sổ GitHub ngoài phạm vi; chỉ tiếp tục sau người dùng mở FoMart riêng. Cuối CUA có thao tác người dùng/ảnh lệch AX, dừng input. Không lưu token/screenshot vào repo. Manual host/database test đã dispose; package-lock.json cục bộ giữ ngoài commit. Dashboard online chưa cập nhật vì thiếu ArtifactData. Sau bàn giao, module mới kế tiếp Tỷ lệ ghi nhận cần test plan được duyệt, không backfill module cũ.

## 09/12/2026 — Sau merge Tổn thất, lập kế hoạch Tỷ lệ ghi nhận

PR #33 đã merge `3d0b3ce`, CI push commit merge success. V005 được áp dụng vào database FoMart theo yêu cầu riêng “Hãy thực hiện migration”: khởi động lại container fomart-sqlserver có sẵn, xác minh database ONLINE/RCSI1/V001…V004 đã có, chạy migrate không Seed, rồi kiểm checksum/bảng/PK/FK/3CHECK/quyền app và snapshot_rows0. Không seed/backfill hoặc sửa dữ liệu chứng từ. Các cập nhật chờ merge/chưa migrate trước đó là lịch sử; Not run UI/E2E vẫn giữ nguyên.

Nhánh `docs/report-recording-rate-test-plan`, chỉ tài liệu trước code. Spec mục6.5 quy định U=absdiff unrecorded_sale×giá bán lẻ hiện hành; không tự chuyển sang snapshot giá lúc duyệt. Đề xuất RR-D1…D5: R từ paid sales.total (giữ hàng chưa khai báo), U từ count approved/diffâm đúngreason, hai mốc paid_at/approved_at Việt Nam, giá base hiện hành, thiếu base làm full/rateNULL, D0 không trả0/100giả; một SQL snapshot, tiền chuỗi/BigInteger vượt Int64 và decimal, ratio basis points half-up, tổng+từng ngày tối đa366dòng/UI31ngày. Không migration mới, không đổi Revenue/Count/Catalog hoặc suy ngày/người bán của sai lệch.

| File mới/sửa | Nội dung bước này |
| --- | --- |
| `docs/recording-rate-test-plan.md` (mới) | RR-D1…D5 chờ duyệt; F1/F1M/P/X/N/Q/Z/W/H/L64/Lwide/K/B/S,30caseAPI/20caseUI, expected/contract/luồng/wireframe/cổng red-green |
| `docs/module-workflows.md` | Ghi merge/migrate Tổn thất và module mới chờ duyệt |
| `CLAUDE.md` | Trạng thái mới nhất, không coi kế hoạch mới đã duyệt để code |
| `docs/loss-test-results.md` | Xác nhận CI sau merge và V005 thật, giữ lịch sử/giới hạn nghiệm thu |
| `README.md` | Tiến độ develop đến #33 và phần còn lại của giai đoạn4; không nâng phiên bản phát hành |
| `docs/module-notes/report.md` | Lịch sử, file và quyết định/phạm vi này |

F1knownR46000/knownU15000 nhưng thiếu1giá nên tỷ lệNULL; hoàn thiện giá C cho U20000/D66000/bp6970=69,70%. Đổi giá A làm U21500/bp6815, R hóa đơn giữ nguyên; R1/U31 round3,13%, summary không trung bình rates ngày. Đã tính số học riêng bằng số nguyên lớn, gồm tổng vượt .NET decimal; không chạy implementation để sinh expected. Đây là30/20case kế hoạch, không phải50testpass. Không code/test thực thi/API/UI/DDL trong nhánh này, không tạo thư mục mới/xóa file, không sửa spec thành nghiệp vụ đã duyệt, giữ package-lock.json ngoài commit.

UI kế thừa DESIGN/PRODUCT/Report hiện có, mode Operate; brief/wireframe chờ duyệt, chưa render. Impeccable launcher/context không chạy theo CLAUDE; đọc trực tiếp context/reference, không coi kế hoạch/source là nghiệm thu UI. Sau duyệt mới commit test/red trước code và ghi kết quả riêng. Dashboard online chưa cập nhật vì thiếu ArtifactData. Người dùng tự review/merge; sau module này tiếp gợi ý/phiếu đặt hàng trước khi quay lại module cũ.

### 09/12/2026 – Triển khai Tỷ lệ ghi nhận sau người dùng duyệt

UC-10/SC-14, spec6.5, UC-05/06/09; RR-D1…D5 đã được người dùng “Duyệt”, khóa `e5c24d7`/PR#34. Nhánh `feature/report-recording-rate` từ kế hoạch, không tự merge PR. Không thư mục mới trong source, không xóa file, không migration/scaffold/backfill hoặc thay đổi database người dùng.

| File mới | Vai trò |
| --- | --- |
| `backend/FoMart.Domain/Rules/RecordingRateRules.cs` | Quy tắc tỷ lệ basis points bằng số nguyên lớn, half-up một lần |
| `backend/FoMart.Tests/RecordingRateFixture.cs` | SQL container riêng, fixture F1/F1M thiếu base/giá hiện hành, API chứng từ thật |
| `backend/FoMart.Tests/RecordingRateTests.cs` | HTTP oracle khóa trước code;48 lần chạy sau bổ sung review, money/date/reason/cutoff/snapshot và ledger |
| `backend/FoMart.Tests/RecordingRateReviewHost.cs` | Host manual CUA và các lệnh dựng trạng thái test, không browser automation |
| `frontend/tests/recording-rate.component.test.tsx` |28case component, guard/query/draft/history/cache/timestamp/BigInt/paging/semantics |
| `frontend/src/features/report/pages/RecordingRatePage.tsx` | Form/preset/URL/summary/thiếu giá/daily table-card/pager/disclosure theo wireframe |
| `docs/adr/0007-recording-rate-current-retail-estimate.md` | Quyết định đã duyệt, hậu quả giá hiện hành/ngày duyệt/NULL/độ chính xác |
| `docs/recording-rate-test-results.md` | Red/green, mapping, giới hạn và kết quả review/CUA |

| File sửa | Nội dung |
| --- | --- |
| `backend/FoMart.Application/DTO/Report/ReportModels.cs` | Request/response/day/totals và row tiền chuỗi |
| `backend/FoMart.Application/Interfaces/Repositories/IReportRepository.cs` | Interface read-only mới |
| `backend/FoMart.Application/Services/Report/ReportService.cs` | Capture clock, validate kỳ, fill đủ ngày, BigInteger ratio half-up |
| `backend/FoMart.Infrastructure/Repositories/ReportRepository.cs` | Một statement RCSI, union hai nguồn, grouping sets/distinct, DECIMAL38→chuỗi |
| `backend/FoMart.Api/Controllers/Report/ReportController.cs` | GET/api/reports/recording-rate owner-only, envelope lỗi hiện có |
| `frontend/src/api/report.ts` | Contract/getRecordingRate, AbortSignal |
| `frontend/src/features/report/hooks/useReport.ts` | Query key theo kỳ, guard owner, client page không fetch |
| `frontend/src/app/AppNav.tsx`, `frontend/src/app/router.tsx`, `frontend/src/features/report/pages/OverviewPage.tsx` | Owner navigation, lazy route, lối vào mobile từ Tổng quan; vẫn4tasktabs |
| `frontend/tests/report-navigation.component.test.tsx` | Deep link from/to/page qua RequireAuth/login-return |
| `docs/spec.md`, `docs/module-workflows.md`, `README.md`, `CLAUDE.md`, `docs/module-notes/report.md` | Tiến độ/contract đã duyệt, bằng chứng và giới hạn, giữ lịch sử |

R từ paid sales.total, U từ âm diff approved/unrecorded_sale×retail base hiện tại; dùng paid_at/approved_at VN, không gán ngày/người bán chưa biết. Giá0 khác thiếu base; thiếu giá giữ known subtotal/fullNULL/rateNULL, D0 no_revenue. Tổng tỷ lệ từ R/(R+U), basis points half-up, không average ngày. SQL tách hai nguồn tránh nhân join và không đọc moves cho U; toàn kỳ/distinct/ngày chung snapshot. Tiền DECIMAL(38,0) xuất chuỗi qua BigInteger/BigInt, kể cả vượt .NET decimal. UI giữ hệ thống thiết kế, không đổi DESIGN hoặc thêm thư viện.

Test riêng `37b1008`/`8e0768e` trước code. Red đầu có lỗi fixture, đã sửa CHECK/created_by/missing base/case isolation, không đổi expected; red hợp lệ API46fail/1pass404, UI23fail/2pass. SQL empty aggregate không có row được xử lý đúng oracle. Retry confirm Sales giữ409 hiện có (`6ede0a7`), R không nhân; không sửa Sales. Review độc lập nêu test wall-clock, concurrency/day/counts, history/timestamp và daily fixture; đã pin paid_at trên DB test, thêm readers quanh commit, approval visibility, F1 ngày chính xác, history/auth-return và timestamp assertions. Hồi quy API263/263 và bộ sau review48/48; frontend132/132, build/lint qua. Có build test bị DLL manual-host giữ, chạy output riêng đạt, không gọi lỗi hạ tầng là red.

Native Chrome CUA login→deep link và real API F1: R46000/knownU15000/full/rateNULL,6dòng/5phiếu/4SP/1thiếu; daily8108/8824/NULL/NULL/0/NULL. Kiểm các vùng được mô tả trong results ở320/390/768/1024/1440×844, không suy toàn matrix. F1M host API U20000/bp6970/ledger0, browser refresh chưa thành công nên không gọi E2E. Tool từng trả ảnh VSCode hoặc báo thao tác người dùng; chỉ tương tác khi ảnh/AX khớp, dừng input khi không xác lập được. Chưa zoom200%, keyboard/SR đầy đủ, thiết bị thật hoặc API→browser chain; giữ Draft PR và reviewer disposition recapture cho render. Ảnh/log/TRX trong TestResults cục bộ, không commit token hoặc nội dung riêng tư. Dashboard online chưa cập nhật vì thiếu ArtifactData. Sau bàn giao tiếp gợi ý/phiếu đặt hàng trước module cũ.

Cách thử API: owner JWT, `GET /api/reports/recording-rate?from=2026-12-01&to=2026-12-06`; UI `/bao-cao/ty-le-ghi-nhan` chọn kỳ. Giữ database người dùng nguyên trạng và package-lock.json ngoài commit. Đã push implementation `6ae4325`, [Draft PR #35](https://github.com/lhknguyen15/FoMart/pull/35) vào develop; PR kế hoạch #34 chưa merge tại lần xác minh, nhánh tính năng có cả kế hoạch đã duyệt. Reviewer xác nhận sửa F1M fixture ở scope riêng, không ship toàn màn hình. Đã stop/dispose host và Vite5188 riêng, không dừng container/dev của người dùng. Người dùng review/merge; không phát hành main trong bước này.
