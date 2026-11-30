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
