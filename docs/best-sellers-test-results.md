# Bằng chứng kiểm thử hàng bán chạy

**Cập nhật 03/12/2026:** người dùng đã merge [PR #27](https://github.com/lhknguyen15/FoMart/pull/27) vào develop `69e040d9d0a4631c9d9e743ff8a1f65e1428137b`, đã xác minh qua GitHub. Đây là xác nhận merge, không phải bằng chứng nghiệm thu thêm UI/E2E. Các trạng thái và sự cố ghi dưới đây giữ nguyên; chuyển sang kế hoạch module mới Hàng tồn lâu, chưa backfill các case cũ.

02/12/2026. Expected khóa kế hoạch `f721cb1`, contract/test riêng `fb5137e` trước implementation. Người dùng yêu cầu tiếp tục sau khi trình PR #26; sau đó xác nhận merge, đã kiểm tra develop `f6e173d`. Không thay expected để khớp code. Hồi quy refresh viết/commit riêng `16461bd` sau khi phát hiện UX thiếu trạng thái cập nhật.

## Red và green

- API red: 38 tests discover, 1 pass (fallback anonymous 401), 37 fail vì endpoint 404; `TestResults/best-sellers-red.log`, `TestResults/best-sellers/red/best-sellers-red.trx`. Không có lỗi khởi tạo SQL trong lần red này.
- Component red: 14 case mới fail tại assertion thiếu BestSellersPage; 16 case frontend cũ pass. `TestResults/best-sellers-component-red.log`. Đây là Node/jsdom, không browser.
- API green ban đầu: 38/38 pass; `TestResults/best-sellers-green.log`. Các test dùng API/SQL Server Testcontainers riêng, không DB FoMart.
- Hồi quy backend cuối: **72/72 pass, 0 skipped**, gồm 38 bán chạy và 34 lãi gộp, build không cảnh báo; `TestResults/best-sellers-final.log`, `TestResults/best-sellers/final/best-sellers-final.trx`. Đã có assertion BS-10 tie độc lập metric phụ, BS-18 loại ngày tạo ngoài khoảng nhận tiền, BS-30 nhận hàng/chuyển kho tự động/bán/kiểm kê sau kỳ không đổi summary/items lịch sử và sổ kho đối soát sạch.
- Component green mới nhất: 32/32 pass, gồm 15 case component bán chạy và hồi quy điều hướng/Auth/router/lãi gộp. `TestResults/best-sellers-component-final.log`.
- Hồi quy refresh: 1 fail trước sửa (`TestResults/best-sellers-refresh-red.log`), code thêm trạng thái cập nhật nhìn thấy được rồi green. Expected không đổi.
- Frontend build/lint qua, không cảnh báo bundle lớn: `TestResults/best-sellers-build-final.log`, `TestResults/best-sellers-lint-final.log`. Initial build có lỗi kiểu tuple/undefined trong JSX, đã sửa type trước build cuối; không tính compile error là red nghiệp vụ.
- Một lần chạy hồi quy trong lúc review host còn chạy bị khóa DLL trên Windows (MSB3021/3027); đã dừng host, chạy lại riêng. Đây là lỗi điều phối môi trường kiểm tra, không tính là red tính năng. Không sửa expected/production code để chữa khóa DLL.

## API/backend: phạm vi thực tế

Test file `backend/FoMart.Tests/BestSellersTests.cs`: BS-01…BS-30 được mở rộng theory thành 38 test executions. Tên case theo kế hoạch. BS-06/08 thực hiện tạo sản phẩm đa đơn vị, nhập hai lô và bán qua API thật; F1/K/Q/L dùng SQL fixture có nhãn để dựng dữ liệu lịch sử/NULL/số lớn độc lập với service. BS-29 dùng transaction SQL có barrier trước/sau commit hủy; không phải kiểm thử tải đồng thời diện rộng.

- F1: 959.000đ = 914.000đ đã khai báo + 45.000đ chưa khai báo; 6 hóa đơn/7 dòng. Hai thứ tự quantity/revenue, invoice distinct, zero revenue, inactive và trùng tên.
- K: đúng 10 hàng, top 64.000đ + ngoài top 1.000đ; limit 20 trả 11 hàng/65.000đ. Q: quantity NULL toàn sản phẩm, loại khỏi top quantity; tiền vẫn đối chiếu. L: API trả chuỗi `9007199254740993`, qty `4000000000`; component giữ nguyên từng đồng qua BigInt.
- Quyền 401/403, khoảng/metric/limit sai 400, biên VN, 366/367 và ngày nhuận, snapshot giá, đối chiếu Revenue/GrossProfit.
- BS-11: đã kiểm tra đổi tên, trùng tên, inactive và bỏ nhóm. Đợt bổ sung bên dưới kiểm tra riêng chuyển giữa hai nhóm có tên và đổi tên đơn vị cơ sở qua API thật.

## UI thực tế qua CUA

Chrome Windows, bản production preview loopback 5188, fixture F1/API/SQL Server riêng. Screenshot được quan sát trong phiên CUA; không có PNG lưu repo. Trình duyệt chính thu nhỏ, đã dùng tab kiểm tra riêng trong cửa sổ Chrome khác; không thao tác các tab cá nhân. Không lưu mật khẩu fixture.

| Phần đã kiểm tra | Kết quả quan sát |
| --- | --- |
| Deep link chưa đăng nhập → đăng nhập thật | Giữ from/to/metric/limit; tải 6 hóa đơn, 959.000đ. |
| F1 quantity → revenue | Quantity C,A,B,D,E; revenue B,D,A,E,C. A 26 chai/264.000đ; undeclared 45.000đ riêng; B/D bằng tiền theo ID. |
| Select top 10 → 20, reload | URL limit=20, control/tiêu đề giữ Top 20; F1 chỉ có 5 sản phẩm, không coi là nghiệm thu cutoff K qua browser. |
| Preset Hôm nay, Back/Forward | Hôm nay 0 hóa đơn có empty riêng; Back về 29–30/11/revenue/top20; Forward về Hôm nay. |
| 320 × 844 và 390 × 844 | Input/nút xếp dọc, preset wrap; thẻ đủ nhãn/đơn vị và phân biệt hai “Nước mẫu” bằng ID; summary/ngày không thấy cắt ngang trong vùng đã xem. Hàng tab tác vụ cuộn ngang riêng ở 320, không thêm tab thứ 5. |
| 768 × 844 | Danh sách thẻ; các giá trị/thứ tự F1 đọc được. |
| 1024 × 844, 1440 × 844 | Sidebar và bảng, nhãn/đơn vị/5 hàng đúng; nội dung đã xem không bị cắt. |
| Zoom 200% cửa sổ desktop | Summary/khoảng ngày đọc được, reflow về khung tác vụ; chưa kiểm tra toàn bộ form/ranking ở zoom này. Đã khôi phục zoom sau kiểm tra. |

Các kết quả trên chỉ bao phủ dữ liệu F1 và vùng đã nhìn/thao tác, không thay mọi expected của BS-UI-17/18/19. Đã đóng tab riêng, khôi phục cửa sổ/zoom, dừng preview và review host, fixture dispose container. Không thực thi browser automation bằng shell/Playwright/CI; dùng CUA theo giới hạn công cụ hiện tại.

## Mapping UI và phần còn thiếu

| Case | Bằng chứng / trạng thái |
| --- | --- |
| BS-UI-01 | Component owner guard/no request pass; đợt bổ sung CUA đã đăng nhập staff bằng PIN, deep link bị chặn, sidebar desktop không có Bán chạy. Không dùng quan sát UI để khẳng định network request count. |
| BS-UI-02/03/04/05/06 | Component pass; CUA F1 hai metric/date preview, preset và URL; invalid/draft-preservation toàn luồng browser chưa chạy. |
| BS-UI-07 | Component top totals pass; CUA đổi top/reload F1 pass; cutoff K 11 sản phẩm trong browser chưa chạy. |
| BS-UI-08/09 | Component undeclared-only/unknown qty pass; CUA mới F1 có undeclared. Fixture Q/only undeclared trong browser Not run. |
| BS-UI-10/11/12/13 | Component response cũ/loading/visible refresh/error retry/empty pass; CUA empty pass; browser error/chậm/refresh lỗi Not run. |
| BS-UI-14 | Guard/Auth regression và CUA deep link/login/reload/history pass trong luồng đã mô tả; history khi draft đang sửa chưa chạy. |
| BS-UI-15/16 | Component BigInt pass; CUA trùng tên/inactive F1. Tên dài/tiền L trong browser Not run. |
| BS-UI-17 | Partial theo viewport/zoom ở bảng trên; chưa xem mọi trạng thái/dữ liệu dài tại từng viewport. |
| BS-UI-18 | Not run keyboard/screen reader thực tế; source label/focus/status không thay kiểm thử accessibility. |
| BS-UI-19 | Not run luồng tạo/nhập/bán/hủy qua browser đến báo cáo. API thật của BS-06/08 và UI F1 độc lập không phải cùng một E2E browser. |
| BS-UI-20 | Source links/owner menu/4 tab; CUA đã nhìn tab/sidebar và link trên report; chưa click qua toàn bộ đường vào ở cả hai role. |

## Critique → audit → polish

Impeccable theo CLAUDE: không launcher/binary/detector. Hai đánh giá độc lập bằng source; A (thiết kế) hoàn tất trước B (kỹ thuật) vào tổng hợp. A chấm tạm 28/40, không phải điểm nghiệm thu UI. Cả hai nêu thiếu status refresh nhìn thấy; đã có regression red rồi sửa. Đã sửa phân cấp summary, wrap tên nhóm dài và thêm heading ranking. B không thấy lỗi aggregate/cutoff/precision, nêu thiếu assertion BS-18 và thiếu hoạt động kho BS-30; đã bổ sung để chạy hồi quy cuối. Nhận xét source và kiểm tra CUA ghi riêng, không gán case pass vì code review. Questions skipped: phạm vi thực hiện đã được duyệt, review nội bộ để sửa theo kế hoạch.

**Chưa tuyên bố nghiệm thu đầy đủ toàn bộ UI/E2E. Các phần chưa chạy được giữ rõ để review PR.**

## Bổ sung sau PR #27 – 02/12/2026

- CI push và pull_request tại head `56942bc` đều success trước đợt bổ sung.
- Thêm test `BS11_CurrentNamedCategoryAndBaseUnit`: tạo hai nhóm có tên/sản phẩm qua API, dựng sale fixture lịch sử, đổi tên sản phẩm/chuyển nhóm/đặt inactive và đổi tên đơn vị cơ sở qua API. Report trả metadata mới, vẫn `26` và `12345` snapshot; thay giá hiện tại không đổi doanh thu. Đây là bổ sung coverage BS-11/BS-D3 đã duyệt, không đổi expected hoặc production code. **Hồi quy 73/73 pass, 0 skipped**, backend build không cảnh báo. Log `TestResults/best-sellers-followup.log`, TRX `TestResults/best-sellers/followup/best-sellers-followup.trx`.
- CUA production: staff `0900000002`/PIN fixture đăng nhập từ deep link; hiển thị “Báo cáo bán chạy chỉ dành cho chủ tiệm.” Sidebar desktop chỉ có tác vụ, không có các báo cáo. Owner fixture đăng nhập lại có mục Bán chạy và F1 959.000đ. Không lưu mật khẩu/PIN vào Chrome.
- Công cụ nhiều lần trả screenshot không khớp cửa sổ (nội dung ngoài FoMart hoặc VS Code). Automatic approval review chặn đọc cửa sổ riêng tư/tiếp tục khi target không chắc chắn. Đã nhờ người dùng đưa FoMart lên trước; phục hồi được để kiểm tra quyền, sau đó lỗi target lặp lại nên dừng UI. Một indexed click bị lệch sang Chrome Contact info; đã đóng tab mở nhầm, không thay cài đặt. Chưa có bằng chứng UI mới cho K/Q/L/long content/error/accessibility.
- Chuẩn bị BS-UI-19: đã tạo sản phẩm “CUA E2E đa đơn vị”, nhập hai lô (20 chai mỗi lô), bán 1 thùng +2 chai qua API fixture; expected độc lập 26 chai/264.000đ/1 hóa đơn. Lần đầu gửi UUIDv4 bị API từ chối 400 đúng contract; sửa trình dựng fixture dùng UUIDv7 rồi tạo sale thành công, không sửa sản phẩm. **Chưa mở/đối chiếu báo cáo của sale này hai metric và chưa hủy/refresh qua browser**, nên BS-UI-19 vẫn Not run phần nghiệm thu; không coi bước dựng dữ liệu là pass E2E. Log khởi động lần đầu dùng nhầm port review-host cũ gây proxy ECONNREFUSED; đã đọc file readiness mới và khởi động lại preview đúng port trước khi đăng nhập staff.
- Đã dừng preview/review host và dispose container sau đợt bổ sung. Tab FoMart thử nghiệm còn mở do công cụ không xác lập target ổn định để đóng an toàn. Không dùng shell/Playwright để vượt giới hạn browser. PR tiếp tục draft.
