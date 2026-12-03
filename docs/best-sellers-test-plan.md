# Kế hoạch kiểm thử trước triển khai: hàng bán chạy

Ngày 02/12/2026. UC-10, SC-14; BR-07/08/09/10/11, quy ước ngày nhận tiền của Report.

**Trạng thái: đã được người dùng yêu cầu tiếp tục sau khi trình PR #26, ngày 02/12/2026.** Khóa BS-D1…D5 và expected tại `f721cb1`; sau khi khóa/test-first, người dùng xác nhận merge PR #26, đã kiểm tra develop `f6e173d`. Contract chốt riêng trước test/code. Đây là expected, chưa phải kết quả thực thi; không thay expected để khớp implementation.

## 1. Phạm vi

- Chủ tiệm xem top sản phẩm theo số lượng hoặc doanh thu trong khoảng ngày. Giai đoạn 4, sau lãi gộp PR #25 đã merge `b590726`.
- Module này chỉ hàng bán chạy; hàng tồn lâu, giá trị tồn, tổn thất, tỷ lệ ghi nhận, gợi ý/phiếu đặt hàng và Excel làm các bước sau. Không quay lại bổ sung test toàn bộ module cũ.
- Kế thừa ngày nhận tiền Việt Nam, hai đầu bao gồm, chỉ hóa đơn trạng thái hiện tại paid; hóa đơn chờ/hủy không tính. Hủy sau đó sửa lại báo cáo khoảng nhận tiền gốc. Tối đa 366 ngày, không sau hôm nay.
- Báo cáo chỉ đọc; không thay snapshot bán, tồn, sổ kho, cấu hình sản phẩm hay trạng thái chứng từ. Không suy số bán từ biến động kho (nhập/chuyển/hủy/kiểm kê không phải bán).
- Schema hiện có: `sale_lines.product_id`, `qty`, `base_qty`, `line_total`, `unit_id`; `sales.paid_at/status`; danh mục sản phẩm và đơn vị cơ sở. Đọc schema để kiểm tra tính khả thi, không dùng service tạo expected. Chưa dự kiến migration.

## 2. Các quyết định cần duyệt

| Mã | Đề xuất | Ý nghĩa |
| --- | --- | --- |
| BS-D1 | Số lượng sản phẩm lấy SUM của **base_qty snapshot lúc bán**; không cộng qty của thùng với chai, không nhân factor hiện tại. Hiện tên đơn vị cơ sở cạnh số lượng từng sản phẩm; không hiện tổng số lượng toàn bộ sản phẩm | 1 thùng 24 + 2 chai = 26 chai. Top số lượng là số đơn vị cơ sở từng sản phẩm, không phải thước đo chung cho chai/kg/hộp; phải nói rõ trên UI |
| BS-D2 | Hàng chưa khai báo (`product_id NULL`) không tham gia xếp hạng sản phẩm ở cả hai cách xem. Hiện riêng doanh thu, số dòng và số hóa đơn có hàng chưa khai báo. Nếu sản phẩm đã khai báo có dòng `base_qty NULL` thì số lượng sản phẩm đó là NULL: vẫn được xếp theo doanh thu, bị loại khỏi top số lượng và có cảnh báo | Không gộp tên nhập tay thành một sản phẩm hoặc tự gán số lượng 0. Không phân chia doanh thu dòng thiếu số lượng theo suy đoán. NULL có thể xuất hiện trong dữ liệu cũ/nhập ngoài API; nếu contract muốn từ chối toàn báo cáo cần duyệt phương án khác |
| BS-D3 | Gom theo product_id, dùng tên sản phẩm/nhóm/đơn vị cơ sở hiện tại; giữ hàng ngừng bán. Sort metric giảm dần rồi product_id tăng dần, chỉ trả đúng N hàng, không mở rộng top khi hòa. Top mặc định 10; cho chọn 10/20/50 | Tên trùng vẫn là hai hàng. Sản phẩm doanh thu 0 vẫn có thể đứng đầu top số lượng; không thêm lãi gộp vào thứ tự |
| BS-D4 | Tách doanh thu toàn khoảng, doanh thu sản phẩm đã khai báo, doanh thu chưa khai báo, doanh thu top và doanh thu sản phẩm ngoài top. `ngoài top = đã khai báo − top`, kể cả sản phẩm không đủ số lượng khi xem theo số lượng. Các tổng/nhóm cùng snapshot truy vấn | Không trình bày doanh thu top như toàn bộ doanh thu. Có thể đối chiếu với Revenue/GrossProfit cùng khoảng. Không tính phần trăm để tránh thêm quy tắc làm tròn |
| BS-D5 | Các tổng tiền và số lượng cơ sở của API mới dùng chuỗi số nguyên thập phân trong JSON (qty chưa biết vẫn NULL), backend aggregate bằng BIGINT/long; frontend format qua BigInt, không ép sang Number. ID, rank, limit và số đếm nhỏ theo kiểu hiện có; không thay contract các API Report cũ | Tránh mất chính xác khi tổng vượt Number.MAX_SAFE_INTEGER. Ví dụ `9007199254740993` phải hiển thị chính xác, không thành `9007199254740992`. Contract sẽ đặt tên trường cụ thể sau duyệt |

Nếu đổi quyết định, sửa expected liên quan trước khi duyệt và khóa phiên bản. Chưa đưa các đề xuất này thành nghiệp vụ đã chốt trong spec.

## 3. Fixture F1 và expected tính tay

Khoảng 29–30/11/2026, giờ Việt Nam. Sáu hóa đơn paid S1–S6 nhận tiền trong khoảng, các dòng sau đủ điều kiện. ID chỉ là ký hiệu ổn định của fixture, không phụ thuộc identity database thật.

| Hóa đơn/dòng | Sản phẩm | ID | Đơn vị bán × qty | base_qty snapshot | Doanh thu |
| --- | --- | ---: | --- | ---: | ---: |
| S1/1 | A, Nước mẫu | 101 | 1 thùng, factor lúc bán 24 | 24 chai | 240.000 |
| S1/2 | A, Nước mẫu | 101 | 2 chai | 2 chai | 24.000 |
| S2/1 | B, Bánh mẫu | 102 | 10 gói | 10 gói | 300.000 |
| S3/1 | C, Hàng tặng | 103 | 30 cái | 30 cái | 0 |
| S4/1 | D, Hộp mẫu | 104 | 10 hộp | 10 hộp | 300.000 |
| S5/1 | E, Nước mẫu (ngừng bán, trùng tên A) | 105 | 5 chai | 5 chai | 50.000 |
| S6/1 | Hàng chưa khai báo | NULL | 3 đơn vị nhập tay | NULL | 45.000 |

Thêm một hóa đơn pending_payment A và một hóa đơn cancelled B cùng khoảng, có số tiền/số lượng lớn để phát hiện lọt trạng thái; chúng không đổi expected. S1 có 2 dòng cùng sản phẩm nhưng chỉ 1 hóa đơn của A. Ít nhất một dòng bán phân bổ nhiều lô trong fixture API thật để phát hiện join nhân số lượng/doanh thu.

| Tổng | Expected |
| --- | ---: |
| Doanh thu toàn khoảng | 959.000đ |
| Hóa đơn hợp lệ / dòng hợp lệ | 6 / 7 |
| Doanh thu đã khai báo / chưa khai báo | 914.000đ / 45.000đ |
| Sản phẩm đã bán / dòng chưa khai báo / hóa đơn có hàng chưa khai báo | 5 / 1 / 1 |
| Top 10 (ở cả hai cách xem): doanh thu / ngoài top | 914.000đ / 0đ |

Top **số lượng**: C (30 cái, 0đ), A (26 chai, 264.000đ), B (10 gói, 300.000đ), D (10 hộp, 300.000đ), E (5 chai, 50.000đ). B trước D do ID.

Top **doanh thu**: B (300.000đ), D (300.000đ), A (264.000đ), E (50.000đ), C (0đ). Mỗi hàng có số lượng kèm đơn vị cơ sở; A có 1 hóa đơn / 2 dòng. Không cộng số hóa đơn từng sản phẩm thành số hóa đơn toàn khoảng.

## 4. Fixture K, Q và biên

- **K — cutoff:** 11 sản phẩm ID 201…211. ID 201/202 đều qty cơ sở 1, doanh thu 1.000đ; ID 203…211 lần lượt qty 3…11, doanh thu 3.000…11.000đ, mỗi sản phẩm một hóa đơn. Tổng doanh thu 65.000đ. Top 10 cả hai metric là 211…203,201; doanh thu top 64.000đ, ngoài top 1.000đ. ID 202 không lọt top vì hòa; chọn 20 thì đủ 11 hàng, top 65.000đ/ngoài top 0đ.
- **Q — thiếu số lượng:** hai dòng cùng sản phẩm A, doanh thu 10.000đ/base_qty 2 và 5.000đ/base_qty NULL; một sản phẩm B có doanh thu 20.000đ/base_qty 1. Tổng 35.000đ đã khai báo; A qty NULL, 1 dòng thiếu qty. Theo doanh thu: B,A, top 35.000đ/ngoài top 0đ. Theo số lượng: chỉ B, top 20.000đ/ngoài top 15.000đ; không công bố A bán 2 hoặc 0. Fixture dữ liệu cũ dùng SQL trong container riêng, không sửa API bán hàng để cho phép NULL.
- **M — nhiều hóa đơn:** hai sản phẩm trong cùng một hóa đơn, mỗi sản phẩm có paidCount 1 nhưng summary paidCount 1. Doanh thu bằng tổng hai dòng.
- **L — số lớn:** hai dòng base_qty 2.000.000.000 mỗi dòng cho cùng sản phẩm → tổng 4.000.000.000. Hai dòng doanh thu 9.007.199.254.740.992 và 1 → tổng 9.007.199.254.740.993; cả giá trị dòng/tổng trong BIGINT, fixture SQL riêng, không qua phép tính Number của JavaScript để seed expected. Theo BS-D5 API trả chuỗi chính xác, UI hiện `9.007.199.254.740.993đ`, không làm tròn mất 1 đồng.

## 5. API/backend: test case trước code

Tất cả case hiện **Not run**. Route đề xuất `GET /api/reports/best-sellers?from&to&metric=quantity|revenue&limit=10|20|50`, owner, response envelope chung. Thiếu from/to là 400; metric/limit bỏ trống lần lượt quantity/10, giá trị khác 400. Contract tên trường JSON sẽ khóa sau duyệt, trước viết test.

| Mã | Tình huống | Expected/nguồn |
| --- | --- | --- |
| BS-01 | Không JWT | 401; không lộ báo cáo |
| BS-02 | Staff, kể cả staff_can_see_cost bật | 403; owner được 200, BR-08/SC-14 |
| BS-03 | F1 theo số lượng | Đúng thứ tự/giá trị ở mục 3; A 26 chai, không phải 3 đơn vị bán |
| BS-04 | F1 theo doanh thu | B,D,A,E,C; tổng/top/ngoài top đúng |
| BS-05 | Hai dòng cùng sản phẩm cùng hóa đơn | A 1 hóa đơn/2 dòng; không nhân paidCount |
| BS-06 | Bán một dòng qua hai lô thật | Revenue/base_qty/lineCount không bị nhân bởi số lô |
| BS-07 | Đổi giá bán sau bán | Doanh thu dùng line_total snapshot; tổng không đổi, BR-07 |
| BS-08 | Nhiều đơn vị thùng/chai | Dùng base_qty, không qty hoặc factor hiện tại; kiểm tra bằng API bán thật |
| BS-09 | K top 10 và top 20 | Cutoff, tie và các tổng như mục 4; không trả 11 hàng cho top 10 |
| BS-10 | Bằng metric nhưng khác metric phụ | Vẫn ID tăng, không ngầm thêm thứ tự phụ theo doanh thu/qty |
| BS-11 | Trùng tên, inactive, đổi tên/chuyển nhóm | Tách ID; tên/nhóm hiện tại; inactive không mất doanh thu |
| BS-12 | Hàng chưa khai báo F1 | Ngoài ranking, riêng 45.000đ/1 dòng/1 hóa đơn; tổng vẫn 959.000đ |
| BS-13 | Chỉ hàng chưa khai báo | Top rỗng nhưng báo cáo không phải “không có hóa đơn”; toàn bộ doanh thu ở chưa khai báo |
| BS-14 | Fixture Q | Qty A NULL, cảnh báo thiếu qty; top/ngoài top đúng cả hai metric |
| BS-15 | Hóa đơn 0đ, qty > 0 | Được tính và xếp top số lượng; không loại chỉ vì revenue=0 |
| BS-16 | Fixture M | Summary distinct hóa đơn, không SUM paidCount nhóm |
| BS-17 | Pending/cancelled | Không vào doanh thu, số lượng, count, cutoff |
| BS-18 | Lập hôm trước, trả tiền trong khoảng | Tính theo paid_at, không created_at |
| BS-19 | Nhận tiền đúng 00:00 ngày đầu VN / ngay trước đó | Bao gồm 17:00 UTC ngày trước; loại mốc trước đó |
| BS-20 | Nhận tiền ngay trước/sau 00:00 ngày sau ngày cuối VN | Bao gồm mốc trước; loại mốc đúng 00:00 ngày sau |
| BS-21 | Hủy hóa đơn sau khoảng | Loại khỏi khoảng nhận tiền gốc và ranking, không ghi doanh thu âm ngày hủy |
| BS-22 | Ngày rỗng/sai format/không tồn tại/đảo khoảng/tương lai | 400; không tự sửa thành ngày mặc định |
| BS-23 | Cùng ngày, ngày nhuận, 366/367 ngày | Cùng ngày/nhuận hợp lệ/366 được; 367 hoặc ngày nhuận sai 400 |
| BS-24 | Metric/limit bỏ trống và giá trị không hỗ trợ | Default quantity/10; sai 400, kể cả limit 0/âm/11/chuỗi |
| BS-25 | Fixture L | Tổng nguyên 64 bit chính xác; API trả chuỗi tiền/qty, UI không overflow INT32 hay mất 1 đồng khi vượt MAX_SAFE_INTEGER |
| BS-26 | Không có hóa đơn | Tổng 0, top rỗng, counts 0, updatedAt UTC Z |
| BS-27 | Cộng tiền đối chiếu | all=declared+undeclared; declared=top+other, từng metric/limit |
| BS-28 | Đối chiếu Revenue/GrossProfit | Doanh thu và summary paidCount cùng khoảng bằng nhau; không cần vốn để tính bán chạy |
| BS-29 | Báo cáo trong lúc hủy có barrier | Summary/top/other/undeclared cùng snapshot trước hoặc sau hủy; không trộn hai thời điểm |
| BS-30 | Đọc lặp lại với nhập/chuyển/kiểm kê | Báo cáo không thay dữ liệu; hoạt động kho không giả thành sale; ledger-check khớp trước/sau |

## 6. Frontend: luồng, wireframe, test case

Route đề xuất `/bao-cao/ban-chay`, owner. Desktop menu bên; mobile đi từ Tổng quan và liên kết giữa các báo cáo, giữ 4 tab tác vụ. Hôm nay/7 ngày qua/Tháng này và khoảng tùy chọn; mặc định tháng này, quantity, top 10. Cả bốn filter lưu URL. Đổi ngày nháp chưa gọi API; nút Xem báo cáo áp dụng. Đổi metric/top áp dụng ngay cho khoảng đã áp dụng, giữ bản nháp ngày đang sửa; chỉ submit/preset mới thay khoảng. Back/Forward đồng bộ filter đã áp dụng và reset bản nháp theo URL.

Wireframe định hướng, giữ DESIGN.md hiện tại; không phải ảnh nghiệm thu:

```text
Hàng bán chạy                         Doanh thu · Lãi gộp
Từ ngày [picker]  Đến ngày [picker]     [Xem báo cáo]
Ngày đã chọn: dd/mm/yyyy dưới mỗi ô
[Hôm nay] [7 ngày qua] [Tháng này]
Xếp theo [Số lượng | Doanh thu]   Hiện [Top 10 | 20 | 50]
Từ dd/mm/yyyy đến dd/mm/yyyy   Cập nhật ...    [Làm mới]
Doanh thu toàn khoảng ... · ... hóa đơn
Đã khai báo ... · Chưa khai báo ... (... dòng, ... hóa đơn)
Doanh thu top ... · Sản phẩm ngoài top ...
Số lượng theo đơn vị cơ sở từng sản phẩm; không so quy cách chai/kg/hộp.
[Cảnh báo thiếu số lượng nếu có, đứng trước ranking]
Hạng | Sản phẩm / Nhóm | Số lượng + đơn vị | Doanh thu | Hóa đơn
1 ...
Mobile: thẻ theo cùng thứ tự, mỗi thẻ đủ nhãn và đơn vị.
```

| Mã | Tình huống | Expected |
| --- | --- | --- |
| BS-UI-01 | Staff mở route trực tiếp, menu/mobile | Không thấy link owner; alert chặn route và không gọi API |
| BS-UI-02 | F1 quantity/revenue | Thứ tự, thứ hạng 1…N, tiền và đơn vị đúng mục 3; metric active rõ |
| BS-UI-03 | Sửa ngày chưa submit | Không gọi API; hiển thị ngày đã chọn dd/mm/yyyy dù browser locale Anh |
| BS-UI-04 | Query sai/ngày lỗi/limit/metric sai | Không gọi API với query sai; hướng dẫn sửa rõ, không tự nạp báo cáo default |
| BS-UI-05 | Preset, kể cả bấm lại cùng preset | URL/ô ngày đồng bộ, bỏ draft cũ và lỗi cũ; ngày VN đúng |
| BS-UI-06 | Đổi metric/top khi còn draft ngày | Request dùng khoảng đã áp dụng, giữ draft; chỉ Xem báo cáo/preset mới đổi khoảng |
| BS-UI-07 | Top 10→20 fixture K | Từ 10 lên 11 hàng; top/other từ 64.000/1.000 sang 65.000/0 |
| BS-UI-08 | F1 chưa khai báo / chỉ chưa khai báo | Cảnh báo và số tiền riêng; top rỗng không che summary hoặc gọi là không có hóa đơn |
| BS-UI-09 | Q | Hiện chưa xác định số lượng của A, không 0; cảnh báo lý do loại khỏi quantity top; other vẫn đúng |
| BS-UI-10 | Chuyển filter khi request trước chậm | Không hiển thị data cũ như data mới; đáp ứng cũ không đè metric/range mới |
| BS-UI-11 | Initial loading, route lazy, refresh | Loading có status; refresh dữ liệu cũ được đánh dấu đang cập nhật; không hiện tổng cũ dưới nhãn khoảng mới |
| BS-UI-12 | Lỗi đầu/lỗi refresh/retry | Thông báo lỗi, nút thử lại hoạt động, data cache nếu còn phải được nói rõ |
| BS-UI-13 | Không có hóa đơn vs doanh thu 0 có sale | Empty chỉ khi không có hóa đơn; hàng tặng vẫn xếp quantity top |
| BS-UI-14 | Back/Forward/reload/deep link qua login | Giữ range, metric, limit; draft đồng bộ URL khi history đổi; không mất query sau login |
| BS-UI-15 | Tên dài, trùng tên, inactive | Wrap, phân biệt qua nhóm/ID nếu cần; inactive vẫn hiện, không đánh đồng hai hàng |
| BS-UI-16 | Tiền lớn/qty lớn | Chính xác, không ký pháp khoa học, không tràn/thành số âm; đơn vị luôn kèm qty |
| BS-UI-17 | Viewport 320/390/768/1024/1440, zoom 200% | Filter/nút không cắt, bảng→thẻ theo breakpoint, đọc đủ nhãn/đơn vị, không tràn ngang toàn trang |
| BS-UI-18 | Keyboard và screen reader | Tab/focus rõ, label/error liên kết input, selection được công bố, status tải/cập nhật có ý nghĩa, thứ tự ranking đọc đúng |
| BS-UI-19 | E2E dữ liệu thật riêng | API tạo đa đơn vị/nhập/bán; mở báo cáo hai metric, đối chiếu kỳ vọng; hủy sale rồi refresh ranking/tổng giảm đúng |
| BS-UI-20 | Hồi quy điều hướng | Tổng quan/Doanh thu/Lãi gộp mở được Bán chạy trên desktop/mobile; không thêm tab tác vụ thứ 5 hoặc lộ quyền staff |

## 7. Cổng thực hiện và bằng chứng

1. Người dùng duyệt phạm vi, BS-D1…D5, fixture/expected, API và wireframe. Trước duyệt chỉ tài liệu; tất cả case Not run.
2. Khóa commit kế hoạch, chốt JSON/status/error, mapper từng case → test cụ thể. Commit test trước implementation. SQL Server Testcontainers/API riêng, không sửa DB FoMart; fixture nghiệp vụ bán/nhập qua API, fixture lịch sử bất thường qua SQL có nhãn.
3. Chạy red vì endpoint/hành vi chưa có; lỗi Docker/SQL/browser không được tính red nghiệp vụ. Không sửa expected đã khóa nếu chưa được duyệt lại.
4. Implement → green API/component → build/lint → CUA trên bản production, có bằng chứng trạng thái/viewport/E2E đã chạy. Với browser dùng công cụ được phép; không chạy Playwright/CI gián tiếp để vượt giới hạn CUA hiện tại. Cần test hook/fixture API riêng để dựng lỗi/chậm/barrier mà không giả lập UI qua shell.
5. PR ghi rõ case pass/fail/Not run và commit gắn bằng chứng; không suy từ source review thành UI pass. CI API/component không thay browser. Người dùng tự merge; chưa bổ sung test toàn bộ module cũ.

**Chưa có kết quả thực thi. Không có code tính năng, test tự động, migration hoặc thay đổi database trong bước tài liệu này.** Các hạn chế UI/E2E của lãi gộp sau merge vẫn lưu ở `gross-profit-test-results.md`; việc chuyển module không đổi các mục đó thành pass.
