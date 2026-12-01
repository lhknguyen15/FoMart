# Kế hoạch kiểm thử trước triển khai: báo cáo lãi gộp

Ngày: 01/12/2026. UC-10, SC-14; liên quan BR-06, BR-07, BR-08, BR-11 và quy ước ngày nhận tiền của Report.

**Trạng thái: đã duyệt qua merge PR #24 (`1164969`) và yêu cầu thực hiện ngày 01/12/2026.** Khóa D1, D2 (cộng chính xác rồi làm tròn, có adjustment), D3 và fixture F1/R tại kế hoạch `0c984d6`. Các kết quả dưới đây là expected, không phải kết quả thực thi; bằng chứng red/green ghi riêng. Theo chỉ đạo: hoàn tất module mới trước khi bổ sung test module cũ.

## 1. Phạm vi và nguồn yêu cầu

- Chủ tiệm xem doanh thu, giá vốn và lãi gộp theo khoảng ngày, sản phẩm, nhóm hàng. Không thêm Excel, ca làm, sửa giá vốn lịch sử hoặc drill-down hóa đơn ở bước này.
- Yêu cầu nghiệp vụ xuất phát từ UC-10 trong `docs/spec.md`; dữ liệu giá bán/giá vốn tại lúc bán theo BR-06/07; ẩn thông tin vốn với nhân viên theo BR-08; tiền nguyên đồng/giá vốn thập phân theo BR-11.
- Kế thừa phần ngày đã được chốt: hai đầu bao gồm, giờ Việt Nam, ngày nhận tiền, chỉ hóa đơn hiện tại paid; tối đa 366 ngày và không sau hôm nay. Hủy sau đó điều chỉnh ngày nhận tiền gốc.
- Đọc schema hiện tại chỉ để xác định dữ liệu có sẵn: sale_lines.cost_total có thể NULL nếu có phần giá vốn chưa biết; hàng chưa khai báo không có product_id. Không lấy giá nhập mới nhất thay cho giá vốn lịch sử.
- Quy tắc mới phải được duyệt trước khi đưa vào spec và code. Các ví dụ ở đây dùng số tính tay, không gọi service báo cáo để tạo expected.

## 2. Các quyết định cần duyệt

| Mã | Đề xuất để duyệt | Lý do / hệ quả |
| --- | --- | --- |
| D1 | Nếu có dòng thiếu giá vốn: tổng giá vốn đầy đủ và lãi gộp đầy đủ là NULL; UI ghi “Chưa xác định đầy đủ”. Tách doanh thu đã biết vốn, doanh thu chưa biết vốn, giá vốn và lãi của phần đã biết. Dòng trộn lô biết/chưa biết vốn được coi toàn dòng là chưa biết, không tự chia doanh thu theo tỷ lệ | Không mặc định NULL thành 0 hoặc lấy doanh thu toàn bộ trừ giá vốn một phần. Giá vốn bằng 0 thật vẫn là đã biết. Không tự suy ra cận trên lợi nhuận |
| D2 | Cộng giá vốn chính xác trong từng phạm vi rồi làm tròn một lần về đồng, nửa đồng ra xa 0. Lãi = doanh thu phần đã biết − giá vốn phần đã biết sau làm tròn. Nếu cộng số đã làm tròn của các nhóm khác tổng, trả/hiện riêng “Chênh lệch làm tròn” | Phù hợp cách MoneyRules hiện làm ở tổng hóa đơn; các phạm vi khác nhau vẫn có thể lệch vài đồng. Không cam kết tổng lãi báo cáo bằng tổng lãi từng hóa đơn đã làm tròn. Phương án thay thế: làm tròn từng dòng rồi cộng, nhưng có thể lệch tổng giá vốn hóa đơn hiện có. Cần chọn trước khi khóa test GP-12 |
| D3 | Nhóm theo product_id và category hiện tại; tên sản phẩm/nhóm hiện tại. Giữ sản phẩm ngừng bán và nhóm NULL “Chưa phân nhóm”. Hàng chưa khai báo gom riêng “Hàng chưa khai báo”, không gộp với sản phẩm chưa phân nhóm | Chưa có snapshot nhóm hàng lúc bán. Đổi tên/chuyển nhóm có thể thay cách phân loại lịch sử nhưng không đổi tổng tiền. Không giả lập lịch sử không có dữ liệu |

Nếu không đồng ý D1/D2/D3, sửa quyết định và expected liên quan trước khi duyệt. Không implement một lựa chọn mặc định khi chưa có phản hồi.

## 3. Fixture F1: tự tính expected

Khoảng 29–30/11/2026 (giờ Việt Nam). Mỗi dòng dưới là một hóa đơn paid độc lập, nhận tiền trong khoảng; chỉ F1-2 chuyển khoản, các dòng khác tiền mặt. Không có phần lẻ trong F1. Nhóm đồ uống, thực phẩm và các sản phẩm đều là dữ liệu kiểm thử.

| Dòng | Sản phẩm / nhóm | Doanh thu | Giá vốn chính xác | Phân loại |
| --- | --- | ---: | ---: | --- |
| F1-1 | A / Đồ uống | 20.000 | 12.000 | Biết vốn |
| F1-2 | A / Đồ uống | 10.000 | 7.000 | Biết vốn |
| F1-3 | B / Thực phẩm | 15.000 | NULL | Chưa biết vốn |
| F1-4 | Hàng chưa khai báo | 5.000 | NULL | Chưa biết vốn |
| F1-5 | C / Chưa phân nhóm | 10.000 | 12.000 | Biết vốn, bán lỗ |
| F1-6 | D / Thực phẩm | 0 | 2.000 | Biết vốn, tặng hàng |
| F1-7 | E / Đồ uống | 1.000 | 0 | Biết vốn bằng 0 thật |

Expected theo D1: doanh thu 61.000; 7 hóa đơn/7 dòng; doanh thu biết vốn 41.000; doanh thu chưa biết vốn 20.000; 5 dòng biết vốn/2 dòng chưa biết; giá vốn phần biết 33.000; lãi phần biết 8.000; giá vốn và lãi đầy đủ NULL. Tiền mặt 51.000 + chuyển khoản 10.000 = 61.000.

| Nhóm | Doanh thu | Doanh thu biết/chưa biết vốn | Giá vốn phần biết | Lãi phần biết | Lãi đầy đủ |
| --- | ---: | ---: | ---: | ---: | --- |
| Đồ uống (A, E) | 31.000 | 31.000 / 0 | 19.000 | 12.000 | 12.000 |
| Thực phẩm (B, D) | 15.000 | 0 / 15.000 | 2.000 | -2.000 | NULL |
| Chưa phân nhóm (C) | 10.000 | 10.000 / 0 | 12.000 | -2.000 | -2.000 |
| Hàng chưa khai báo | 5.000 | 0 / 5.000 | 0 (không có dòng biết vốn) | 0 (chỉ phần biết) | NULL |

Trong nhóm chỉ có dòng chưa biết vốn, UI không dùng 0 của “phần biết” làm lãi thật; ưu tiên nhãn chưa xác định và doanh thu thiếu vốn. Tính đầy đủ theo số dòng thiếu vốn, không theo doanh thu thiếu vốn (dòng thiếu vốn 0 đồng vẫn làm báo cáo chưa đầy đủ).

## 4. Test case backend/API

Mọi case hiện ở trạng thái **Not run**. Integration dùng SQL Server thật trong môi trường riêng; không dùng database FoMart đang làm việc. Fixture tạo chứng từ qua API khi có thể; timestamp quá khứ chỉ chỉnh trong database kiểm thử.

| ID | Tiền điều kiện / thao tác | Kết quả mong đợi | Nguồn |
| --- | --- | --- | --- |
| GP-01 | GET chưa đăng nhập | 401 theo envelope chung, không có dữ liệu vốn/lãi | BR-08, auth |
| GP-02 | Staff gọi trực tiếp API, kể cả được cấu hình xem giá nhập | 403; không chỉ ẩn nút UI | SC-14 |
| GP-03 | Owner xem F1 | Đúng toàn bộ summary và 4 nhóm ở mục 3 | UC-10, D1/D3 |
| GP-04 | Chỉ lấy F1-1, F1-2 | Doanh thu 30.000, vốn/lãi đầy đủ 19.000/11.000, không cảnh báo thiếu vốn | BR-06 |
| GP-05 | Chỉ F1-3, F1-4 | Doanh thu 20.000, thiếu vốn 20.000, đầy đủ=false, vốn/lãi đầy đủ NULL | D1 |
| GP-06 | Chỉ F1-7 vốn 0 | Vốn 0, lãi 1.000, đầy đủ=true | BR-11, D1 |
| GP-07 | Chỉ F1-5 và F1-6 | Doanh thu 10.000, vốn 14.000, lãi -4.000; không chặn/đổi dấu âm thành 0 | UC-10 |
| GP-08 | Một dòng doanh thu 0, cost_total NULL | Doanh thu thiếu vốn 0 nhưng số dòng thiếu vốn 1, lãi đầy đủ NULL | D1 |
| GP-09 | Một dòng bán qua 2 lô vốn 3.000 và 4.000, doanh thu 10.000 | Vốn 7.000, lãi 3.000; không nhân doanh thu vì join nhiều lô | BR-06 |
| GP-10 | Một dòng có một phần vốn 3.000 và một phần vốn NULL, cost_total NULL; doanh thu 10.000 | Toàn dòng doanh thu chưa biết vốn 10.000; không công bố lãi 7.000 | D1 |
| GP-11 | Sau bán đổi giá bán, giá nhập mới, hoặc kiểm kê/bù lô tạm | Vốn snapshot dòng đã biết giữ nguyên; dòng snapshot NULL vẫn NULL nếu không có nghiệp vụ sửa vốn được duyệt riêng | BR-06/07 |
| GP-12 | Fixture R: một hóa đơn, 2 dòng khác sản phẩm, mỗi dòng doanh thu 1 và vốn 0,5 | Theo D2: tổng vốn 1/lãi 1; mỗi sản phẩm vốn 1/lãi 0; adjustment tổng so với cộng sản phẩm: vốn -1, lãi +1. Nếu chọn làm tròn từng dòng: tổng vốn 2/lãi 0. Chỉ khóa một expected sau duyệt D2 | BR-11, D2 |
| GP-13 | Một dòng doanh thu 1, vốn 1,5000 | Vốn hiển thị 2, lãi -1; làm tròn nửa ra xa 0 | BR-11 |
| GP-14 | Hóa đơn cash và transfer cùng tổng/dòng/vốn | Cùng cách tính lãi, không cộng trùng khi nhận transfer lại | UC-10, idempotency |
| GP-15 | Lập 28/11, nhận tiền 29/11; xem 29–30/11 | Có trong báo cáo; xem riêng 28/11 thì không có | Quy ước Report |
| GP-16 | paid_at=28/11 17:00:00.000Z; xem 29/11 | Bao gồm (00:00 Việt Nam) | NFR-08 |
| GP-17 | paid_at=28/11 16:59:59.999Z hoặc 29/11 17:00:00.000Z; xem 29/11 | Cả hai loại; 29/11 16:59:59.999Z được gồm | NFR-08 |
| GP-18 | Hóa đơn pending hoặc đã hủy, vốn vẫn lưu | Không cộng doanh thu/vốn/lãi/số hóa đơn | Quy ước Report |
| GP-19 | Paid 29/11, hủy 30/11 | Xem lại 29/11 loại toàn hóa đơn; 30/11 không ghi lãi âm do hủy | Quy ước Report |
| GP-20 | Khoảng không có hóa đơn | Doanh thu/vốn/lãi 0, dòng thiếu 0, đầy đủ=true, danh sách nhóm rỗng | UC-10 |
| GP-21 | Thiếu from/to; ngày sai 30/02; đảo khoảng; ngày tương lai | 400, không tự sửa khoảng/500 | Quy ước Report |
| GP-22 | 01/12/2025–01/12/2026 (366 ngày); 30/11/2025–01/12/2026 (367 ngày) | Khoảng thứ nhất hợp lệ, thứ hai 400 | Quy ước Report |
| GP-23 | Doanh thu 3.000.000.000, vốn 2.000.000.000 | Lãi 1.000.000.000, không tràn int32 | BR-11 |
| GP-24 | Hai sản phẩm trùng tên/nhóm trùng tên, ID khác | Không gộp nhầm bằng tên; tổng tiền giữ đúng | D3 |
| GP-25 | Đổi tên/chuyển nhóm A sau khi bán, hoặc ngừng bán | Theo D3: vẫn có A, nhóm/tên hiện tại; tổng khoảng giữ nguyên | D3 |
| GP-26 | Sản phẩm C không nhóm và hàng chưa khai báo | Hai bucket khác nhau, không mất doanh thu | D3 |
| GP-27 | F1 so với báo cáo doanh thu cùng khoảng | Doanh thu 61.000 và số hóa đơn 7 khớp; số hóa đơn tổng distinct, không cộng số hóa đơn các nhóm nếu một hóa đơn có nhiều nhóm | UC-10 |
| GP-28 | Một hóa đơn chứa 2 sản phẩm/2 nhóm | Summary paidCount=1, lineCount=2; từng dòng chỉ được cộng 1 lần | UC-10 |
| GP-29 | Cộng doanh thu biết/chưa biết, sản phẩm, nhóm và adjustment | Doanh thu biết+chưa biết=tổng; nhóm nguyên đồng khớp sau adjustment; NULL không biến thành vốn 0 | D1/D2 |
| GP-30 | Đọc báo cáo nhiều lần; hủy giao dịch khi truy vấn đồng thời | Không thay stock/stock_moves; từng response có summary/nhóm cùng snapshot, toàn trước hoặc toàn sau hủy | BR-02, snapshot |

GP-30 cần fixture có điều khiển transaction/barrier, không chỉ đọc ngẫu nhiên rồi kết luận đã kiểm tra đồng thời. Tài khoản và dữ liệu kết quả được định danh bằng ID fixture, không phụ thuộc seed ngẫu nhiên.

## 5. Hợp đồng để viết test tích hợp (đề xuất)

- Endpoint dự kiến: `GET /api/reports/gross-profit?from=2026-11-29&to=2026-11-30`; 200/400/401/403 theo envelope chung; mọi timestamp UTC có Z. Query cùng quy tắc Revenue.
- Mỗi summary/group cần: tổng doanh thu; doanh thu biết/chưa biết vốn; số dòng thiếu vốn; cờ đầy đủ; vốn/lãi đầy đủ nullable; vốn/lãi phần biết; ID/tên nhóm. Summary có số hóa đơn distinct, không suy ra bằng cộng nhóm. Không đưa tỷ suất lãi vào scope ban đầu để tránh chia cho 0 hoặc hiểu lãi phần biết như lãi toàn bộ.
- Danh sách riêng theo sản phẩm và nhóm; hàng chưa khai báo có loại bucket riêng, không dùng cùng NULL với chưa phân nhóm. Thứ tự ổn định: doanh thu giảm dần, rồi loại bucket/ID để tie-break.
- Nếu duyệt D2, hợp đồng phải thể hiện adjustment đối chiếu summary với từng kiểu nhóm; expected chi tiết khóa trước khi viết test. Không để frontend tự tính lại vốn/lãi từ tiền đã làm tròn.
- Tên JSON/kiểu DTO và giới hạn phân trang chốt trong bản hợp đồng sau phản hồi D1–D3, trước khi chạy red; chưa coi đây là API đã tồn tại.

## 6. Luồng và phác bố cục frontend

Điểm vào: owner từ Tổng quan/Báo cáo doanh thu hoặc sidebar “Lãi gộp”; staff không thấy. Route dự kiến `/bao-cao/lai-gop`. Dùng nhận diện hiện tại trong DESIGN.md, không đổi khung bán hàng.

```text
Lãi gộp                                  [Doanh thu]
Từ ngày [         ]  Đến ngày [         ] [Xem báo cáo]
[Hôm nay] [7 ngày qua] [Tháng này]

Khoảng đang xem ...        Cập nhật ...   [Làm mới]
Doanh thu tất cả: 61.000đ
Lãi gộp toàn bộ: Chưa xác định đầy đủ
2 dòng / 20.000đ doanh thu chưa biết giá vốn

Phần đã biết vốn
Doanh thu 41.000đ | Giá vốn 33.000đ | Lãi 8.000đ

[Theo sản phẩm] [Theo nhóm hàng]
Tên | Doanh thu | Giá vốn phần biết | Lãi phần biết | Tình trạng
... nhóm thiếu vốn ghi rõ Chưa xác định đầy đủ ...
Chênh lệch làm tròn ... (chỉ khi khác 0 và D2 được duyệt)
[Trang trước] ... [Trang sau]
```

- Desktop: form/tóm tắt phía trên, bảng phía dưới; mobile: một cột, thẻ theo nhóm, tên và số có thể xuống dòng. Chuyển cách xem ở trước danh sách. Dự kiến 30 nhóm/trang để tránh dựng toàn bộ dữ liệu trên điện thoại.
- Khi đầy đủ: nhãn “Lãi gộp” có giá trị; khi thiếu: nhãn “Lãi phần đã biết vốn” chỉ đứng trong khu vực phần biết. Không chỉ đổi màu, không hiển thị 8.000đ như lãi đầy đủ của F1.
- Khi không có hóa đơn: thông báo rỗng và tổng 0, không cảnh báo thiếu vốn. Dòng vốn NULL doanh thu 0 vẫn cảnh báo thiếu.
- Tạm không có liên kết từng nhóm đến Hóa đơn do bộ lọc ngày lập khác ngày nhận tiền; không đưa người dùng đến danh sách sai phạm vi.

## 7. Test case frontend và E2E

Component dùng response fixture F1 cố định, độc lập backend implementation. E2E dùng backend/SQL Server riêng có fixture xác định. Không dùng mock thành công để kết luận integration đã qua.

| ID | Thao tác / trạng thái | Expected có thể nghiệm thu |
| --- | --- | --- |
| UI-01 | Staff mở menu và gõ route trực tiếp | Không có menu, route báo không được phép; không gọi API vốn/lãi; server GP-02 vẫn bắt buộc |
| UI-02 | Owner mở trang | Tháng này đến hôm nay Việt Nam; form có nhãn, khoảng dữ liệu hiển thị rõ; gọi đúng from/to |
| UI-03 | Sai thứ tự/ngày trống/tương lai/>366 ngày | Lỗi gắn trường, focus được lỗi, không gọi API sai; sửa rồi submit được |
| UI-04 | Sửa draft chưa submit | Báo cáo giữ nhãn khoảng đã áp dụng; không gắn số cũ cho draft mới |
| UI-05 | Sửa draft rồi bấm lại preset cùng khoảng | Ô ngày và lỗi cũ reset đúng preset; báo cáo/URL/ô nhập cùng phạm vi |
| UI-06 | URL sai; Back/Forward; tải lại URL đúng | URL sai được báo và cho sửa, không tự hiện số sai; URL đúng khôi phục phạm vi và form |
| UI-07 | Response F1 | Đúng copy/số ở wireframe; lãi đầy đủ chưa xác định; 8.000đ ghi rõ chỉ phần biết vốn |
| UI-08 | Response chỉ F1-7; response dòng thiếu vốn doanh thu 0 | Trường hợp đầu lãi đầy đủ 1.000đ; trường hợp sau vẫn cảnh báo thiếu, không suy luận qua doanh thu thiếu=0 |
| UI-09 | Chọn Theo sản phẩm/Theo nhóm hàng | Dùng đúng dữ liệu, tổng giữ nguyên, bucket chưa khai báo và chưa phân nhóm khác nhau |
| UI-10 | Lãi âm; vốn 0; số lớn; tên dài/trùng tên | Hiển thị đúng dấu/đồng, không chỉ màu; không cắt mất số; ID không gộp nhầm |
| UI-11 | Tải lần đầu; đổi khoảng khi request cũ chậm | Có loading; response cũ về sau không thay báo cáo khoảng mới; không gán nhầm dữ liệu/cache |
| UI-12 | Lỗi mạng/500; Thử lại; lỗi khi làm mới có dữ liệu cũ | Có lỗi và nút recovery; giữ cùng phạm vi; nếu giữ số cũ phải ghi rõ dữ liệu lần tải trước |
| UI-13 | Không có hóa đơn và tất cả vốn đều thiếu | Hai trạng thái khác nhau; thiếu vốn không dùng thông báo “không có dữ liệu” |
| UI-14 | Làm mới; đổi khoảng có cache; tải xong | Live status thông báo khoảng/trạng thái hoàn tất; không đọc toàn bộ bảng; nút xử lý có trạng thái phù hợp |
| UI-15 | 31 và 61 nhóm; đổi khoảng khi đang trang cuối | Trang 30 dòng không lặp/mất nhóm; đổi phạm vi về trang đầu; Prev/Next disable đúng |
| UI-16 | Bán/nhận chuyển khoản/hủy từ màn khác rồi quay lại | Báo cáo và cờ đầy đủ làm mới đúng; tổng doanh thu đối chiếu Revenue cùng khoảng |
| UI-17 | D2 fixture R | Có adjustment đúng loại nhóm nếu khác 0; không tự cộng nhóm rồi ghi đè summary |
| UI-18 | Bàn phím và screen reader | Thứ tự focus hợp lý, control có tên, lỗi liên kết input, bảng có caption/header, chuyển cách xem báo trạng thái |
| UI-19 | 320×800, 390×844, 768×1024, 1024×768, 1440×900; zoom 200% | Không tràn toàn trang/cắt mất số, form dùng được; mobile thẻ/desktop bảng theo DESIGN; nút chính ≥48px, phụ ≥44px |
| UI-20 | Đối chiếu ảnh render với wireframe đã duyệt, đủ/thiếu/rỗng/lỗi/tên dài | Copy và thứ tự thông tin đúng, cảnh báo không chỉ dựa màu; screenshot gắn viewport/fixture/commit, không lấy ảnh Revenue cũ làm chứng cứ |

UI-18/19/20 cần thực thi trên trình duyệt; kiểm tra điện thoại thật cần bằng chứng riêng, không coi giả lập viewport là thử thiết bị thật. Build/lint/source review không thay thế các case này.

## 8. Thứ tự thực hiện và tiêu chí bàn giao

1. Người dùng duyệt D1–D3, fixture F1/R, test case và wireframe. Ghi ngày/phiên bản/commit đã duyệt; hiện chưa có.
2. Khóa expected và hợp đồng API. Tách test về commit trước implementation, lưu trong repo; hạ tầng xUnit/Testcontainers và frontend component/E2E được khai báo trong cây thư mục trước khi tạo. Không tải thêm package trước bước duyệt này.
3. Chạy test red, lưu lệnh, commit, số case và nguyên nhân. Phải thất bại do thiếu tính năng/hành vi, không do Docker chưa chạy, test không được discover, lỗi build môi trường hoặc fixture sai.
4. Implement; giữ nguyên expected. Nếu phát hiện yêu cầu/test sai, dừng phần phụ thuộc, trình diff và lý do để người dùng duyệt lại; không sửa expected chỉ để xanh.
5. Green và hồi quy: Revenue/Overview, bán/hủy, đối soát stock_moves=stock. E2E luồng owner, staff bị chặn, báo cáo thiếu vốn, thay khoảng và retry; visual theo UI-19/20. Lưu báo cáo/kết quả/ảnh gắn commit; case chưa chạy ghi Not run, không ghi Pass.
6. PR gồm trace UC/BR → case → bằng chứng, các giới hạn và rủi ro còn lại. Người dùng tự merge. Reviewer độc lập nếu được giao chỉ là lớp bổ sung; không thay thế bộ test đã khóa trước code.

Kế hoạch gốc được giữ để đối chiếu; cổng hiện tại: **viết test và chạy red trước implementation**. Hợp đồng khóa bổ sung trong `docs/gross-profit-contract.md`.
