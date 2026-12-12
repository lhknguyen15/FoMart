# Gợi ý đặt hàng · Kế hoạch kiểm thử trước triển khai

12/12/2026 · develop `8915697` · **Chờ duyệt OS-D1…D5, bộ dữ liệu, kết quả kỳ vọng, API và phác thảo UI.** Tất cả ca dưới đây chưa chạy.

Theo [UC-03, SC-09 và BR-17](spec.md), chủ tiệm cần biết mặt hàng nào sắp thiếu, nên mua bao nhiêu và mua từ ai. Đề xuất chia công việc theo [luồng đặt và nhập](module-workflows.md).

1. **Lần này** đọc gợi ý theo nhà cung cấp (NCC), giải thích số lượng và cảnh báo thiếu cấu hình. Không ghi dữ liệu, không cần migration.
2. **Kế tiếp** duyệt riêng việc sửa số lượng, thêm/bỏ hàng, chọn NCC, tạo phiếu Đã đặt và sao chép tin nhắn. Sau đó nối nhận hàng một phần/đủ/thừa với UC-04, giữ luồng nhập trực tiếp. Chỉ hoàn thành bước 1 chưa đủ nghiệm thu UC-03.

## Quyết định đề xuất

| Mã | Quy tắc và lý do |
|---|---|
| OS-D1 | Chỉ lấy sản phẩm active có min_stock > 0 và tổng tồn S < min_stock, cùng quy tắc lọc Low trong ProductRepository. Cộng stock.qty có dấu ở mọi lô, mọi vị trí kể cả vị trí ngừng dùng, thiếu bản ghi tính 0. Không dùng min_shelf_stock. Giữ cờ needs_count. Ngưỡng 0 tắt nhắc kể cả khi âm. |
| OS-D2 | B là tổng sale_lines.base_qty theo product_id của hóa đơn đang paid, theo paid_at trong 14 ngày lịch Việt Nam gồm hôm nay đến thời điểm T. Chia cố định 14 kể cả ngày trống. Tính cả hàng tặng 0 đồng và đơn vị bán đã ngừng dùng. Loại hàng chưa khai báo, pending, cancelled và chênh kiểm kê. Không suy doanh số từ xuất kho. |
| OS-D3 | C lấy từ stores.reorder_cover_days (mặc định 7). F là hệ số đơn vị nhập. N = B × C − 14 × S. Nếu N > 0, gợi ý làm tròn lên N / (14 × F) đơn vị nhập. Nếu N ≤ 0 vẫn liệt kê hàng dưới ngưỡng với nhãn “Chưa cần đặt” và số gợi ý null. Không nâng lên min_stock hoặc trừ phiếu đang đặt. Hiện nhắc kiểm tra phiếu chưa nhận để tránh đặt trùng. B = 0 và S âm vẫn gợi ý bù âm, kèm cảnh báo kiểm kê. |
| OS-D4 | Nhóm theo ID NCC mặc định đang hoạt động. Thiếu hoặc ngừng hợp tác vào nhóm cuối “Cần chọn nhà cung cấp”, giữ lý do và lượng gợi ý. Ưu tiên đơn vị nhập mặc định active, nếu thiếu/ngừng dùng thì dùng đơn vị cơ sở active và ghi rõ. Thiếu đơn vị cơ sở active thì giữ dòng, báo cần kiểm tra đơn vị và ẩn lượng gợi ý. Không tự chọn quy cách khác. |
| OS-D5 | Chỉ chủ tiệm. Một lần đọc nhất quán cho tồn, bán, cấu hình, tổng và trang. Chốt T một lần. Phân trang 25 sản phẩm phía server, lặp tiêu đề NCC khi sang trang. Mở từ Tồn kho trên điện thoại và menu bên trên desktop, không thêm tab tác vụ. |

**Độ chính xác.** Trung bình B/14 và số ngày còn đủ bán max(S,0) × 14/B hiển thị 2 chữ số thập phân, làm tròn nửa lên. B = 0 trả ngày null, giải thích “Chưa có lượt bán”. Không lấy số đã hiển thị để tính đặt hàng. Dùng số nguyên đủ rộng trước khi cộng/nhân và chia lấy trần. Không nhân lại hệ số của base_qty. Cộng riêng bán và tồn trước khi ghép để tránh nhân dòng.

## Dữ liệu đối chứng độc lập

F1 cố định T = 2026-12-12T05:00:00.000Z, C = 7. Kỳ 29/11–12/12/2026 bắt đầu 28/11 lúc 17:00 UTC. Tất cả sản phẩm active, đơn vị cơ sở “lon”, trừ khi nêu khác. Tên sản phẩm là mã chữ trong bảng. NCC An (ID 10), Bình (20), Cũ (30, đã ngừng). Các biến thể chạy độc lập từ F1.

| Hàng | NCC | Min | S | B | Đơn vị nhập | Bán/ngày | Còn ngày | Kết quả |
|---|---|---:|---:|---:|---|---:|---:|---|
| A | An | 10 | 3 | 32 | lốc 6 | 2,29 | 1,31 | 3 lốc (thiếu 13 lon) |
| B | An | 8 | 2 | 28 | lốc 6 | 2,00 | 1,00 | 2 lốc vừa tròn |
| C | An | 9 | 5 | 10 | lon | 0,71 | 7,00 | Chưa cần đặt |
| D | Bình | 5 | 0 | 1 | thùng 24 | 0,07 | 0,00 | 1 thùng |
| E | Bình | 4 | −3 | 0 | lốc 6 | 0,00 | — | 1 lốc, kiểm kê |
| F | thiếu | 3 | 1 | 7 | thiếu mặc định | 0,50 | 2,00 | 3 lon, chọn NCC |
| G | Cũ | 2 | 0 | 14 | lốc ngừng dùng | 1,00 | 0,00 | 7 lon, chọn NCC |
| H | An | 5 | 1 | 12 | cơ sở ngừng dùng | 0,86 | 1,17 | Kiểm tra đơn vị |
| I | An | 5 | 5 | 70 | lon | | | Loại, bằng ngưỡng |
| J | An | 0 | −1 | 20 | lon | | | Loại, tắt nhắc |

A có hai lô tại kho +8 và kệ −5. Hai dòng đã trả tiền gồm 2 lốc × 6 đầu kỳ (tiền mặt) và 20 lon đúng T (chuyển khoản đã nhận). D chưa có dòng tồn. E có needs_count. Các hàng khác dùng một dòng bán lẻ bằng B nếu B > 0. Dùng chứng từ và sổ kho đối ứng để ra đúng tồn cuối trong fixture. Mong đợi **8 dòng**, thứ tự A B C H / D E / F G, **6 có lượng gợi ý**, 1 chưa cần đặt, 1 lỗi đơn vị. Không cộng lốc và lon thành tổng số lượng.

## Hợp đồng đề xuất

`GET /api/purchase-orders/suggestions?page=1` → HTTPResponseData chuẩn. Không truyền page mặc định 1. Page nguyên dương Int32. Trang quá cuối trả 200, items rỗng và giữ tổng. Sắp theo nhóm có NCC trước, tên NCC rồi ID, trong nhóm theo tên hàng rồi ID, theo collation hiện hành. Không tách nhóm thiếu theo NCC cũ.

Ví dụ rút gọn F1, chỉ trích dòng A trong dataResponse.

```json
{
  "from": "2026-11-29", "to": "2026-12-12", "updatedAt": "2026-12-12T05:00:00Z",
  "coverDays": 7, "page": 1, "pageSize": 25, "totalCount": 8, "suggestedCount": 6,
  "items": [{
    "productId": 101, "productName": "A", "supplierId": 10, "supplierName": "An",
    "supplierStatus": "active", "minStock": 10, "stock": "3", "needsCount": false,
    "baseUnitName": "lon", "soldBaseQty": "32", "dailyAverage": "2.29", "daysLeft": "1.31",
    "unitId": 1012, "unitName": "lốc", "factor": 6, "unitSource": "default",
    "suggestedQty": "3", "status": "suggested"
  }]
}
```

- ID chỉ minh họa, kiểm theo ID thật của fixture. supplierStatus active/missing/inactive, hai trạng thái sau trả cả ID và tên NCC null. unitSource default/base/missing. Khi missing, unitId/unitName/factor null, baseUnitName chỉ null nếu thiếu hẳn đơn vị cơ sở.
- status ưu tiên missing_unit, sau đó not_needed hoặc suggested. Chỉ suggested có suggestedQty. suggestedCount đếm toàn tập kể cả thiếu NCC. Số lượng tổng hợp là chuỗi nguyên, dailyAverage và daysLeft là chuỗi thập phân dấu chấm hoặc daysLeft null. Không trả giá, vốn, doanh thu hay thông tin liên hệ.

## Ca API và nghiệp vụ

| ID | Dữ liệu hoặc thao tác | Kết quả cần đối chiếu |
|---|---|---|
| A01 | Owner, F1 không truyền page | 200, đúng toàn bảng, tổng, thứ tự, kiểu, kỳ và T |
| A02 | Không token, token hết hạn | 401, không có dữ liệu |
| A03 | Staff dù được xem giá nhập | 403, không lộ dòng hoặc tổng |
| A04 | page 0, −1, 1.5, chữ, 2147483648 | 400 đúng khuôn lỗi |
| A05 | page 2147483647 | 200 rỗng, tổng 8/6, không tràn offset |
| A06 | Tắt ngưỡng toàn bộ | 200, tổng 0/0, items rỗng |
| A07 | I, J và thêm hàng trên ngưỡng nhưng kệ thiếu | Cả ba vắng mặt |
| A08 | Đổi A thành inactive, B incomplete | Loại cả hai, còn 6/4 |
| A09 | A hai lô, hai dòng bán, vị trí kho ngừng dùng | S = 3, B = 32, không nhân đôi |
| A10 | D không tồn, E âm | Đúng F1, E không chia cho 0 |
| A11 | Thêm bán A trước đầu kỳ 1 ms và sau T 1 ms | B vẫn 32, giữ hai mốc biên F1 |
| A12 | Tạo trước kỳ, nhận tiền trong kỳ, 6 lon A, giữ S = 3 | B = 38, đặt 3 lốc |
| A13 | Pending, cancelled, hàng tự nhập tên A, kiểm kê bán sót và xuất hủy, giữ S | B vẫn 32 |
| A14 | D giá 0, ngừng đơn vị bán lịch sử khác đơn vị nhập | Vẫn tính 1 lon đã bán |
| A15 | C thay B lần lượt 9, 10, 11 | null, null, 1 lon |
| A16 | B thay lượng bán 27, 28, 29 | 2, 2, 3 lốc, không làm tròn trung gian |
| A17 | A đổi C dự trữ thành 14 | 29 lon thiếu → 5 lốc, kỳ vẫn 14 ngày |
| A18 | D không bán, S = 0 | 0.00, ngày null, not_needed |
| A19 | E bán 2 lon, giữ S = −3 | Còn 0.00 ngày, đặt 1 lốc |
| A20 | F, G và H | Đúng nguồn, lý do, null và số lượng F1 |
| A21 | Thiếu hẳn base ở dữ liệu cũ, còn mặc định nhập | missing_unit, không rớt dòng |
| A22 | Thêm phiếu ordered và partial cho A | Vẫn 3 lốc, không tự khấu trừ |
| A23 | Hai NCC cùng tên và hai hàng trùng tên trong nhóm | Không gộp ID khác, thứ tự ID tăng |
| A24 | 26 hàng cùng NCC có gợi ý | 25 + 1, không trùng/thiếu, tổng 26/26 cả hai trang |
| A25 | Domain B = 9007199254740993, S = 0, F = 1, C = 7 | 4503599627370497, JSON giữ chữ số khi serialize |
| A26 | S = −3000000000 từ hai vị trí, B = 0, F = 1 | 3000000000, không tràn INT |
| A27 | Trước/sau giao dịch bán 6 lon A | Chỉ nhận (S,B,gợi ý) = (3,32,3) hoặc (−3,38,4), tổng và dòng cùng phiên bản |
| A28 | Đọc lặp, so bảng phiếu, tồn, lô, sổ kho và cờ kiểm kê | Không tạo phiếu, không thay đổi dữ liệu nghiệp vụ |

## Màn hình /dat-hang/goi-y

Chủ tiệm xem nhanh lượng cần mua, kiểm số liệu và phát hiện hàng cần kiểm kê trước khi liên hệ NCC. Dùng hệ thống Operate hiện có trong PRODUCT.md và DESIGN.md. Không hiện nút tạo phiếu khi chức năng chưa có.

```text
Desktop ≥1024
Gợi ý đặt hàng                                      [Làm mới]
29/11–12/12/2026 · Dự trữ 7 ngày · Cập nhật 12:00
8 mặt hàng dưới mức tối thiểu · 6 có gợi ý
Kiểm tra các phiếu chưa nhận trước khi đặt thêm.
An
Hàng   Tồn / Tối thiểu   Bán/ngày    Còn đủ bán    Gợi ý đặt
A      3 / 10 lon        2,29 lon    1,31 ngày     3 lốc × 6 lon
...
                                          [Trước] 1/2 [Sau]

Điện thoại và tablet <1024
Gợi ý đặt hàng            [Làm mới]
29/11–12/12/2026 · Dự trữ 7 ngày
Cập nhật 12:00
8 dưới mức tối thiểu · 6 có gợi ý
Kiểm tra các phiếu chưa nhận
trước khi đặt thêm.
An
A                         3 lốc
1 lốc = 6 lon
Tồn 3 lon · Tối thiểu 10 lon
Bán 2,29 lon/ngày · Còn 1,31 ngày
```

Phân trang minh họa khi có 2 trang, ẩn với F1. Hiện cách tính bằng phần mở rộng “Cách tính” gồm số bán 14 ngày, tồn, dự trữ và quy cách. Dùng chữ cho cảnh báo, số thẳng cột, nút chạm 48 px. Giữ font Be Vietnam Pro và token hiện có.

| ID | Thao tác | Tiêu chí đạt |
|---|---|---|
| U01 | Owner mở từ Tồn kho/menu | Đúng route, active, giữ 4 tab tác vụ trên điện thoại |
| U02 | Staff qua menu và link trực tiếp | Ẩn lối vào, chặn trước truy vấn, không lộ cache owner |
| U03 | Chưa đăng nhập mở ?page=2 | Sau đăng nhập owner trở về đúng trang |
| U04 | Tải lần đầu, lỗi mạng rồi thử lại | Báo đang tải, hiện lỗi và nút thử lại, không báo rỗng giả |
| U05 | Tập rỗng và trang ngoài phạm vi | Phân biệt hai trạng thái, trang vượt có nút về đầu |
| U06 | F1 và mở Cách tính A | Đúng kỳ, tổng, nhóm, 32 lon/14 ngày, 3 lốc × 6 lon |
| U07 | C, D, E | Phân biệt chưa cần đặt, 0 ngày và thiếu lịch sử, cảnh báo tồn âm |
| U08 | F, G, H | Nhãn chọn NCC, lý do dự phòng và lỗi đơn vị đọc được bằng chữ |
| U09 | A25, A26 và tên dài 200 ký tự | Đúng số theo vi-VN, không cắt đơn vị hoặc tràn ngang |
| U10 | page sai, đổi trang, reload, Back/Forward | Sai thì báo và không gọi API, đúng thì URL và nội dung khớp |
| U11 | 26 hàng, trang 1 chậm hơn trang 2 | Không ghi đè trang mới, trang 2 lặp tên NCC |
| U12 | Làm mới thất bại rồi thành công | Ghi rõ dữ liệu cũ, giữ mốc cũ đến khi nhận kết quả mới |
| U13 | 320/390/768/1024/1440 px và zoom 200% | Kiểm đầu, giữa, cuối danh sách, nhóm dài, cảnh báo, phân trang, không che nội dung |
| U14 | Tab, Shift+Tab, Enter, trình đọc màn hình | Focus rõ, đọc nhóm và nhãn số, thông báo tải/lỗi, không bẫy phím |
| U15 | E2E từ F1 bán 6 lon A qua API rồi làm mới, hủy và làm mới | UI từ 3 → 4 → 3 lốc, đối chiếu API và sổ kho cùng DB |
| U16 | E2E nhận thêm 7 lon A qua phiếu nhập trực tiếp | Tồn 10, A biến mất, tổng còn 7/5, không có phiếu đặt mới |

## Trình tự sau duyệt

1. Khóa commit được duyệt, cập nhật quyết định vào spec/ADR. Mọi đổi kỳ vọng cần duyệt lại theo [workflow](dev-workflow.md).
2. Commit test riêng trong backend/FoMart.Tests và frontend/tests. Dùng xUnit, SQL Server Testcontainers, đồng hồ cố định và Vitest. Dựng dữ liệu hợp lệ, kiểm fixture và đối chiếu sổ trước khi ghi nhận red. Không dùng DB FoMart thật.
3. Ghi red do thiếu hành vi, triển khai, chạy green và hồi quy liên quan, build/lint. Đo thêm với 5.000 hàng, 5 người dùng và 1.000 hóa đơn/ngày theo NFR-12, ghi số đo thực tế.
4. Kiểm trình duyệt cùng API test riêng, lưu bằng chứng theo ca, viewport và commit. Ghi riêng ca chưa chạy, kể cả điện thoại thật. Người dùng review và merge.
