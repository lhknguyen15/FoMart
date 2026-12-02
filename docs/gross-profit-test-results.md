# Bằng chứng test lãi gộp

01/12/2026. Kế hoạch khóa `0c984d6`, contract `docs/gross-profit-contract.md`. Đây là kết quả thực thi, tách khỏi expected đã duyệt.

## Red trước implementation

- `dotnet test backend/FoMart.Tests --no-restore --filter 'Category!=Browser' --logger 'trx;LogFileName=gross-profit-red.trx' --results-directory TestResults/red`: discover 34 tests, 1 pass (fallback anonymous 401), 33 fail. Tất cả lỗi sau khi sửa fixture là actual 404 khi gọi endpoint lãi gộp chưa có; không có lỗi SQL/khởi tạo trong lần red cuối. Kết quả TRX ở `TestResults/red/gross-profit-red.trx`, log `TestResults/backend-red.log` (artifact, không commit).
- `npm.cmd run test -- --reporter=verbose`: 12 component tests được discover và fail tại assertion module GrossProfitPage chưa tồn tại. Log `TestResults/component-red.log`. Chạy trong Node/jsdom, không trình duyệt. Không thay expected để xanh.
- Trước lần red hợp lệ đã sửa lỗi hạ tầng fixture: SET QUOTED_IDENTIFIER phải là batch riêng để CREATE TRIGGER đứng đầu batch; fixture cancelled phải điền metadata theo CHECK; xác nhận lại hóa đơn paid trả 409 theo API đang có, test vẫn yêu cầu không cộng trùng tiền. Không tính các lần khởi tạo lỗi là red nghiệp vụ.

## Giới hạn trình duyệt

Playwright đã có test source cho hành vi, viewport và E2E, nhưng chưa thực thi hợp lệ. Lần thử đầu thiếu browser binary; lệnh chạy lại Chrome headless bị automatic approval review từ chối vì workspace yêu cầu CUA cho browser automation. Không chạy qua runner/CI gián tiếp để tránh lách từ chối. Đợt CUA ngày 02/12 bên dưới bổ sung kiểm tra trực quan có giới hạn; không thay toàn bộ UI-18/19/20 hay bộ E2E. Component tests không thay các kiểm tra trình duyệt.

Không bổ sung test module cũ trong bước này. Hồi quy liên quan Revenue và stock ledger nằm trong test lãi gộp.

## Green sau implementation

- Backend: 34/34 pass, `TestResults/green/gross-profit-green.trx`, `TestResults/backend-green.log`.
- Component: 13/13 pass, `TestResults/component-green.log`. Có thêm regression UI-15: refresh làm số nhóm giảm không được kẹt ở trang cuối rỗng; đã ghi red trong `TestResults/paging-red.log` trước khi sửa.
- Giới hạn coverage: GP-10 mới kiểm tra snapshot NULL, chưa mô phỏng allocation pha trộn qua bán hàng; GP-11 mới đổi giá hiện tại, chưa chạy đủ nhập hàng/kiểm kê; GP-30 dùng transaction SQL kiểm soát và đối chiếu summary, chưa bao phủ mọi bảng nhóm. Không coi những phần này là E2E đầy đủ.

## Kiểm tra UI thực tế qua CUA — 02/12/2026

Môi trường: Chrome trên Windows, frontend loopback cổng 5188, API và SQL Server Testcontainers riêng, fixture F1; không dùng database phát triển. Review host đã dừng và dọn container sau kiểm tra. Screenshot được quan sát trong phiên CUA; không có tệp PNG lưu trong repo. Manual review host pass chỉ xác nhận fixture chạy/dọn được, không phải assertion UI tự động.

| Phạm vi đã thao tác/quan sát | Kết quả |
| --- | --- |
| Desktop, cửa sổ 1920 × 1032; preset 7 ngày qua 26/11–02/12 | Hiển thị 7 hóa đơn, doanh thu 61.000đ, doanh thu biết vốn 41.000đ, vốn 33.000đ, lãi phần biết 8.000đ đúng F1. |
| Cảnh báo thiếu vốn | 2 dòng / 20.000đ chưa biết vốn; vốn và lãi toàn bộ ghi “Chưa xác định đầy đủ”; dòng chưa có vốn không hiện 0 thay thế. |
| Chuyển sản phẩm → nhóm hàng | Bảng đổi sang 4 nhóm; Đồ uống 31.000đ / 19.000đ / 12.000đ; Thực phẩm có cảnh báo thiếu vốn và lãi phần biết -2.000đ; tách Chưa phân nhóm và Hàng chưa khai báo. |
| Responsive 390 × 824 qua DevTools UI | Bộ lọc xếp dọc, nút xem đủ chiều rộng, preset xuống dòng; summary và thẻ nhóm đọc được, không thấy nội dung bị cắt ngang trong các vùng đã cuộn xem. |
| Khoảng mặc định tháng 12 không có dữ liệu | Hiển thị 0 và thông báo rỗng; không hiện số liệu F1 của tháng 11. |

### Phát hiện từ lượt review đầu

1. **Mức vừa — mất bộ lọc sau đăng nhập:** mở deep link có `from/to` khi chưa đăng nhập, đăng nhập xong chỉ trở về pathname và dùng tháng mặc định. Xác nhận nguồn ở `RequireAuth.tsx`: state chỉ giữ `location.pathname`. Đây là hành vi Auth có sẵn, chưa sửa trong lượt kiểm tra UI; cần regression test trước khi sửa.
2. **Mức vừa — định dạng ô ngày phụ thuộc locale:** Chrome tiếng Anh hiển thị `11/26/2026`, `12/02/2026`, trong khi tiêu đề báo cáo dùng `26/11/2026`, `02/12/2026`. Có nguy cơ đọc nhầm ngày/tháng; cần quyết định cách hiển thị ngày nhất quán và test trước khi đổi control.
3. **Mức thấp — cảnh báo khởi tạo router:** DevTools hiện `No HydrateFallback element provided to render during initial hydration`; chưa thấy lỗi render trong các thao tác đã chạy. Chưa sửa router ở lượt review này.

Chưa kiểm tra thực tế: mọi viewport khác (320/768/1024/1440), zoom 200%, keyboard/screen reader, lỗi mạng/retry, dữ liệu dài/61 nhóm trong browser, làm tròn fixture R, phiên staff và thao tác bán hàng → báo cáo đầy đủ. Kết quả responsive là **partial**, chưa kết luận toàn bộ UI đạt nghiệm thu.

## Sửa lỗi theo review UI — 02/12/2026

- Test trước sửa: `TestResults/ui-followup-red.log`, 13 pass / 2 fail đúng nguyên nhân: redirect mất query/hash và thiếu ngày xem trước. Không đổi expected sau khi sửa code.
- Sửa `RequireAuth` giữ cả pathname/search/hash trong đích quay lại. Regression mô phỏng đi qua đăng nhập rồi về đúng deep link trong `frontend/tests/report-navigation.component.test.tsx`; đây là hồi quy trực tiếp phục vụ module mới, không phải đợt bổ sung test toàn bộ Auth.
- Trang lãi gộp thêm “Ngày đã chọn: dd/mm/yyyy” ngay dưới từng ô, liên kết qua `aria-describedby`, cập nhật theo bản nháp trước khi submit và không phát sinh request. Giữ native date picker; định dạng bên trong ô vẫn phụ thuộc browser/OS, không tuyên bố đã ép locale của control.
- Green: 15/15 component tests qua (`TestResults/ui-followup-green.log`). Frontend build và lint qua; build còn cảnh báo bundle trên 500 kB (`TestResults/ui-followup-build.log`), không coi là build không cảnh báo.
- CUA chạy lại trên fixture SQL/API riêng: logout → mở deep link 29–30/11 khi chưa có phiên → đăng nhập thật → URL giữ nguyên cả hai ngày, báo cáo hiển thị 7 hóa đơn / 61.000đ. Xác nhận các ngày xem trước đọc được ở desktop và 390 × 824. Không kiểm tra hash bằng browser; hash đã kiểm tra bằng regression component.
- Hai phát hiện mức vừa đã có sửa và xác minh như trên. Cảnh báo router `HydrateFallback` vẫn còn mở, chưa sửa ở lượt này. Các giới hạn coverage khác giữ nguyên. Đã đóng tab test riêng, dừng Vite và review host; fixture được dọn.

## Hoàn thiện sau review — 02/12/2026

- Router: test mới `frontend/tests/router-startup.component.test.tsx` chặn lazy import để tái hiện mở trực tiếp trang báo cáo. Trước sửa 15 pass / 1 fail vì DOM rỗng (`TestResults/router-red.log`); thêm hydrateFallbackElement “Đang mở trang…” rồi 16/16 pass (`TestResults/router-green.log`). Test kiểm tra cả fallback biến mất khi trang sẵn sàng.
- Bổ sung coverage theo expected đã khóa: GP-10 tạo lô thật và lô tạm bằng chuỗi API bán → nhập → kiểm kê đối soát → hủy hóa đơn cũ → bán trộn; xác nhận snapshot NULL và allocations 1 × 3.000 + 1 × NULL. GP-11 nhập hàng mới và duyệt kiểm kê với vốn mới sau hai hóa đơn known/unknown, xác nhận snapshot cũ không đổi và ledger khớp. GP-30 đối chiếu thêm tổng nhóm sản phẩm/nhóm hàng và adjustments trước/sau commit hủy có kiểm soát.
- Hai lần dựng GP-10 ban đầu sai tiền đề fixture: bán quá tồn lô thật vẫn dùng vốn lô thật (BR-01), và kiểm kê owner không lệch tự duyệt ngay. Đã sửa setup theo nghiệp vụ hiện có; không đổi expected lãi gộp, không sửa allocator/stock count để chiều theo test. Các lần đó không phải red cho lỗi implementation báo cáo.
- Backend cuối: 34/34 pass, không cảnh báo build trong log `TestResults/backend-followup-final.log`, TRX `TestResults/followup/gross-profit-followup-final.trx`. Các giới hạn GP-10/11/30 ghi ở lượt trước đã được bổ sung như trên; GP-30 vẫn là transaction SQL kiểm soát, không phải tải đồng thời diện rộng.
- Build frontend trước tối ưu cảnh báo chunk 569,96 kB; tách React/runtime dùng chung thành chunk cache độc lập qua cấu hình Rolldown, không tăng ngưỡng cảnh báo. Build cuối qua, index 263,73 kB, runtime 314,23 kB, không còn cảnh báo >500 kB (`TestResults/final-build-split.log`); lint qua (`TestResults/final-lint-split.log`).
- Giới hạn: source Playwright chưa chạy; CUA mới kiểm tra các luồng được mô tả phía trên, không thay nghiệm thu toàn bộ viewport, keyboard/screen reader, điện thoại thật và luồng bán → báo cáo qua browser. Chưa chuyển module tiếp theo hoặc bổ sung test toàn bộ module cũ.

- CUA bản production sau tách chunk: mở trực tiếp URL 29–30/11, tải đúng 7 hóa đơn / 61.000đ và lãi phần biết 8.000đ; Console hiển thị 0 messages ở lần kiểm tra này. Không dùng việc production không log warning làm bằng chứng riêng cho cảnh báo dev; regression router bên trên kiểm tra hành vi loading. Đã đóng tab test và dừng preview/fixture.
