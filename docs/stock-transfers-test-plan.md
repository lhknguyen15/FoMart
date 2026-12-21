# UC-07 · Chuyển kho và tự bù khi bán

21/12/2026 · Nền `develop` tại `c3b9a8e`. **Chờ duyệt D1–D7, hợp đồng và kết quả kỳ vọng. Tất cả ca chưa chạy.**

[Đặc tả UC-02, UC-05, UC-07 và SC-11](spec.md) · [Workflow 13.4](module-workflows.md) · [Cách bán và trừ lô hiện tại](module-notes/sales.md) · [Quy trình kiểm thử](dev-workflow.md)

## 1. Phạm vi và quyết định cần duyệt

V001 đã có vị trí, mức tối thiểu trên kệ, phiếu chuyển, dòng sản phẩm và hai loại biến động chuyển kho. API vị trí và thẻ kho đã có. Bán hàng hiện trừ trực tiếp tại kệ mặc định. Chưa có API hay màn hình tạo phiếu chuyển. Không sửa V001. Không phụ thuộc vào việc đã áp dụng V007 tự khóa phiên.

Kiểm thử theo hai nhóm. Nhóm I gồm chuyển thủ công, gợi ý và tra phiếu. Nhóm II tích hợp tự bù khi bán theo BR-18. Cả hai dùng cùng nguyên tắc giữ nguyên lô và tổng tồn. Không coi nhóm I là hoàn tất BR-18.

| ID | Đề xuất |
|---|---|
| D1 | Chủ và nhân viên đều được chuyển ngay giữa hai vị trí đang dùng khác nhau, không chờ duyệt. Dưới hai vị trí đang dùng thì ẩn lối vào, từ chối tạo mới nhưng vẫn đọc được lịch sử. Không sửa, xóa hoặc hủy trực tiếp phiếu đã ghi. Nếu cần chuyển lại, lập phiếu ngược mới. |
| D2 | Gợi ý theo cặp kho sau → kệ được chọn. Mặc định kệ bán chính, chọn kho theo tên rồi ID. Số gợi ý theo đơn vị cơ sở bằng min(tồn khả dụng tại kho đi, max(0, mức tối thiểu trên kệ − tồn khả dụng tại kệ)). Tính tồn khả dụng bằng tổng lô thật còn dùng được cộng lượng âm, chặn dưới tại 0. Không gợi ý khi mức tối thiểu bằng 0. Đổi cặp thì tính lại. Cặp khác vẫn cho chuyển thủ công. |
| D3 | Nhập số nguyên dương theo đơn vị đang dùng. Gộp các dòng cùng sản phẩm sau quy đổi. Giữ ID lô, giá vốn, hạn và ngày nhận. FEFO cho hàng theo hạn, FIFO cho hàng không theo hạn, hòa thì theo ngày nhận rồi ID lô. Lô có hạn hôm nay theo giờ Việt Nam còn dùng được. Không tự chuyển lô tạm, lô hết hạn hoặc lượng âm. Đề xuất cũng chặn chuyển thủ công lô hết hạn trong đợt này. Hàng hết hạn xử lý theo UC-08. |
| D4 | Thiếu một dòng thì hủy toàn bộ yêu cầu thủ công. Mỗi lô có đúng một cặp transfer_out và transfer_in cùng transfer_line_id, cùng lượng tuyệt đối. Chỉ ghi sổ, không cập nhật stock trực tiếp. Kiểm tra lại tồn và trạng thái vị trí trong giao dịch, dùng chung thứ tự khóa sản phẩm với bán hàng. |
| D5 | Dùng requestId UUID cho mỗi lần xác nhận thủ công. Cùng người, cùng khóa và cùng nội dung gửi lại nhận phiếu cũ. Khác nội dung hoặc người thì 409, không trả chi tiết của người khác. V001 chưa có khóa này. Đề xuất bổ sung ràng buộc duy nhất bằng migration mới sau duyệt, chốt số phiên bản theo develop lúc triển khai. Không thay đổi khóa chống trùng của hóa đơn. |
| D6 | Tự bù khi ghi nhận thanh toán. Gom nhu cầu theo sản phẩm, trừ lượng dùng được trên kệ trước khi tính phần cần chuyển. Chỉ bù đủ bán, không bù đến mức tối thiểu. Chọn các lô còn dùng được trên toàn bộ kho sau theo D3, hòa thêm theo ID vị trí. Mỗi kho đi tạo tối đa một phiếu tự động cho một hóa đơn, cùng giao dịch với hóa đơn. Không lấy từ kệ khác. Thiếu sau khi bù thì giữ BR-01 và xác nhận lô hết hạn tại kệ theo BR-05. Từ chối xác nhận thì không ghi phiếu bù. |
| D7 | Hủy hóa đơn đã thanh toán hoàn lại hàng vào đúng lô ở kệ theo UC-06. Giữ phiếu chuyển đã thực hiện vì hàng thực tế đã lên kệ. Không tự chuyển ngược về kho sau. Phiếu chuyển không tạo doanh thu, chi phí, hao hụt hoặc chứng từ nhập mới. |

## 2. Hợp đồng dự kiến

- GET `/api/transfers/suggestions?fromLocationId=…&toLocationId=…&page=1&pageSize=25` trả sản phẩm, đơn vị cơ sở, tồn khả dụng đi và đến, mức tối thiểu, lượng gợi ý. Sắp theo lượng thiếu giảm dần rồi ID sản phẩm. Không giữ chỗ. Trang rỗng trả danh sách rỗng.
- POST `/api/transfers` gồm requestId, fromLocationId, toLocationId, note tùy chọn tối đa 500 ký tự sau trim và lines gồm unitId, qty. Máy chủ tự tìm sản phẩm, hệ số và lô. Không nhận giá vốn, người lập, saleId hoặc isAuto từ client. Tạo mới trả 201, gửi lại đúng trả 200.
- GET `/api/transfers` phân trang theo thời điểm mới nhất rồi ID giảm dần, lọc theo vị trí và loại thủ công/tự động. GET `/api/transfers/{id}` trả mã CK, nơi đi và đến, người lập, thời gian, loại, hóa đơn liên quan nếu có, sản phẩm, lượng cơ sở và chi tiết lô. Không đưa giá vốn vào ba API đọc này hoặc phản hồi tạo phiếu.
- Lỗi theo HTTPResponseData. 401 khi chưa đăng nhập, 400 khi dữ liệu sai, 404 khi ID không tồn tại, 409 khi thiếu tồn, vị trí đã ngừng, sản phẩm đã ngừng dùng hoặc khóa trùng khác nội dung. Cho biết sản phẩm, số yêu cầu và khả dụng khi thiếu. Không tự gửi lại POST sau mất mạng.
- BR-18 đi qua API bán và xác nhận thanh toán hiện có. Phiếu tự động phải liên kết đến hóa đơn, không qua POST thủ công. Không có API công cộng cho phép client tự gắn cờ tự động.

## 3. Dữ liệu độc lập và phép tính

Dùng SQL Server tạm. Mỗi ca bắt đầu lại từ dữ liệu nêu dưới đây, tạo tồn qua chứng từ. O là chủ, S và T là nhân viên. K là kệ mặc định, H là kệ phụ, W và X là kho sau. Vị trí ngừng dùng Z có tồn 0. D là ngày nghiệp vụ Việt Nam. Mỗi ca chỉ dùng các vị trí được nêu.

| ID | Dữ liệu | Kết quả tính tay |
|---|---|---|
| F1 | Sữa A theo hạn, 1 lốc = 6 hộp, mức kệ 12. K có 3 hộp lô K1 hạn D+10 giá vốn 8.000đ. W có A1 nhận D−5 hạn D+7 gồm 8 hộp giá vốn 7.000đ và A2 nhận D−2 hạn D+2 gồm 4 hộp giá vốn 6.000đ. | Gợi ý 9. Chuyển 1 lốc và 1 hộp thành 7 hộp. Lấy A2 4 rồi A1 3. W còn 5, K có 10. Gợi ý mới 2. Tổng 15 hộp, giá trị 104.000đ trước và sau. |
| F2 | B không theo hạn, K có 0, mức 10. W có B1 nhận trước 2 chai và B2 nhận sau 3 chai. | Gợi ý 5. Chuyển 4 lấy 2 + 2, W còn B2 1. Yêu cầu 6 thiếu 1. |
| F3 | W có 2 hộp hết hạn D−1, 3 hạn D, 4 hạn D+1, 1 lô tạm dương 5 và một lô âm 2 hộp. K trống, mức 10. | Khả dụng W là max(0, 3 + 4 − 2) = 5. Chuyển 5 lấy 3 hạn D rồi 2 hạn D+1. Không lấy lô tạm hoặc hết hạn. |
| F4 | F1 bán 8 hộp, giá bán 10.000đ/hộp. | Bù 5 từ W gồm A2 4 và A1 1. W còn 7, K còn 0. Giá vốn bán 24.000 + 7.000 + 24.000 = 55.000đ. Doanh thu 80.000đ, lãi gộp 25.000đ. Hủy bán thì K có 8, W còn 7. |
| F5 | K có 1, W có 2 hạn D+5, X có 3 hạn D+3, H có 9. Bán 5, ca riêng bán 8. | Bán 5 bù X 3 rồi W 1. Bán 8 bù X 3 và W 2, K âm 2 và cần kiểm kê. H luôn còn 9. |
| F6 | W có đúng 10 đơn vị một lô, K trống. Hai máy cùng chuyển 7. Ca khác kiểm kê W khi có 10, chuyển đi 4 trước gửi, thực đếm 6. | Chỉ một phiếu 7 thành công. W còn 3, K có 7. Ca kiểm kê chênh lệch 6 − (10 − 4) = 0. |

## 4. API, SQL và hồi quy

| ID | Thao tác | Kết quả cần kiểm tra |
|---|---|---|
| A01 | Khách, O, S gọi từng API. Thử giả người lập, isAuto, saleId, giá vốn. | Khách 401. O và S được dùng. Không ghi thông tin giả, không trả giá vốn. |
| A02 | Chỉ K và Z, sau đó thêm W. Thử W → W, ID thiếu, Z, ngừng W sau khi mở form. | Ẩn khi chỉ có K. Kiểm tra lỗi 400, 404, 409 theo hợp đồng. Không tạo phiếu lỗi. |
| A03 | F1–F3, mức 0, đủ mức, nhiều kệ và hai trang có cùng độ thiếu. | Đúng công thức, đúng cặp, thứ tự ổn định, không trùng dòng. Đọc nhiều lần không thay đổi tồn. |
| A04 | F1 chuyển bằng hai đơn vị, rồi chuyển thêm 1 hộp vào lô đã có tại K. | Lần đầu 1 phiếu, 1 dòng sản phẩm, 4 biến động −4/+4 và −3/+3. Lần sau cộng vào cùng A1. Không nhân bản lô. |
| A05 | F2, F3, hai lô cùng hạn, cùng giờ nhận, kiểm ranh giới nửa đêm Việt Nam. | Đúng thứ tự D3 và lượng từng lô. Không âm thêm vì chuyển thủ công. |
| A06 | Thiếu khóa, rỗng lines, qty 0, âm, lẻ, tràn số sau quy đổi hoặc gộp. Note 500/501, sản phẩm ngừng. | Biên 500 hợp lệ. Đầu vào sai trả 400 hoặc 409 theo hợp đồng. Không có phiếu dở. |
| A07 | Gộp F1 và F2, yêu cầu 7 A và 6 B. Ép lỗi SQL sau ghi trong ca riêng. | Thiếu B trả 409, lỗi SQL không báo thành công. Không trừ A, mọi bảng chứng từ, sổ và tồn giữ nguyên. |
| A08 | Gửi lại cùng requestId tuần tự, đồng thời, đổi nội dung hoặc đổi S sang T. | Cùng nội dung chỉ một mã CK, một bộ biến động. Khác người hoặc nội dung 409 kể cả khi tồn đã thay đổi. |
| A09 | F6 hai máy dùng khóa khác. Thử bán đồng thời với chuyển và hai phiếu có thứ tự sản phẩm ngược nhau. | Kết quả tương đương thứ tự tuần tự hợp lệ. Không 500, không âm do chuyển, không ghi trùng. |
| A10 | Lọc lịch sử, mở lại phiếu, xem thẻ kho, giá trị tồn và kiểm kê F6. | Truy được mã CK từ hai phía. Tổng stock_moves theo lô và vị trí bằng stock. Đúng chênh lệch F6. Tổng giá trị và báo cáo tổn thất không đổi khi chỉ chuyển. |
| A11 | F4 tiền mặt, lặp saleId, hai dòng cùng sản phẩm. | Đúng F4, một phiếu tự động gắn hóa đơn. Không bù hai lần và không bù đến 12. |
| A12 | F4 chuyển khoản chờ, bỏ chờ, xác nhận hai lần hoặc hai máy đồng thời. | Khi chờ và bỏ chờ chưa có biến động. Chỉ lần xác nhận thành công làm phát sinh một bộ phiếu và trừ bán. |
| A13 | F5, bán khi chỉ có một vị trí, kệ đủ hoặc chỉ còn hàng hết hạn ở kệ. | Đúng F5. Không chuyển khi không cần. BR-05 vẫn yêu cầu xác nhận khi phải dùng lô hết hạn. Từ chối thì không có ghi dở. |
| A14 | Hủy hóa đơn F4, thử hủy lần nữa, ép lỗi lúc trừ bán sau bước bù. | Đúng D7, không hoàn hai lần. Nếu bán lỗi thì cả phiếu chuyển tự động và sổ liên quan đều rollback. |

## 5. SC-11 và kiểm thử trình duyệt

```text
Chuyển kho                         [Lịch sử]
Từ [Kho sau]               Đến [Kệ bán]
[Quét mã]                  [Tìm sản phẩm]
Gợi ý cần chuyển
Sữa A · Kệ 3/12 · Kho 12       [Thêm 9 hộp]

Đang chuyển
Sữa A       [1] [lốc]       + [1] [hộp]
Tổng 7 hộp · Kho còn 5 · Kệ sẽ có 10
[Ghi chú]                   [Kiểm tra phiếu]

Kho sau → Kệ bán · 1 sản phẩm · 7 hộp
[Quay lại]                  [Xác nhận chuyển]
```

| ID | Kịch bản | Kỳ vọng |
|---|---|---|
| U01 | Khách, O và S mở `/chuyen-kho` qua Tồn kho hoặc menu bên, nhập URL trực tiếp khi chỉ có một vị trí. | Khách về đăng nhập. O và S có lối vào khi đủ vị trí, giữ bốn tab chính. Thiếu vị trí có giải thích, không gửi POST. |
| U02 | Tải chậm, lỗi, thử lại, gợi ý rỗng, thay đổi nơi đi hoặc đến. | Không hiển thị tồn của cặp trước. Rỗng vẫn cho quét. Đổi cặp khi có dòng cần xác nhận trước khi bỏ dòng. |
| U03 | Quét camera, máy quét bàn phím, từ chối camera, tìm tên, mã lạ và quét lặp F1. | Có đường nhập thay thế. Giữ đúng đơn vị, cộng số lượng, không tạo hàng chưa khai báo. Không tự gửi phiếu. |
| U04 | Sửa, xóa, hủy xác nhận, nhấn đúp, lỗi 409, mất phản hồi sau gửi. | Giữ dữ liệu để sửa, báo thiếu cụ thể. Không tự thử lại. Thử lại phiếu chưa rõ kết quả phải giữ khóa và nội dung để đối chiếu, không đổi ca gửi hộ. |
| U05 | Thành công, xem lịch sử, thẻ kho và gợi ý. Đổi ca hoặc hết phiên khi đang lập. | Làm mới cả hai vị trí, đúng mã CK. Phân biệt phiếu tự bù. Không hiện dữ liệu riêng hoặc tiếp tục ghi dưới tài khoản mới. |
| U06 | 320, 390, 768, 1024, 1440 px, zoom 200%, bàn phím ảo, Tab, Shift+Tab, Escape và trình đọc màn hình. | Không tràn ngang. Đọc rõ chiều chuyển, đơn vị, lỗi, tồn sau chuyển. Nút chính cao ít nhất 48 px. Focus ở hộp xác nhận và trả về đúng nơi khi đóng. |

| ID | Playwright với API thật, SQL tạm và xác minh sau thao tác |
|---|---|
| E01 | Một vị trí → thêm kho qua API UC-02 → tải lại, O và S thấy lối vào và thao tác được. |
| E02 | F1 từ gợi ý, sửa thành 7, xác nhận, tải lại phiếu, kiểm tồn hai nơi và gợi ý 2. |
| E03 | F2 quét bàn phím rồi tìm tay, chuyển nhiều dòng có một dòng thiếu. Đối chiếu A07. |
| E04 | F6 hai browser context tranh tồn. Cắt phản hồi sau khi server đã ghi ở ca riêng, gửi lại và đối chiếu A08–A09. |
| E05 | F4 và F5 qua màn hình bán, xác nhận chờ, hủy và tra phiếu tự động theo A11–A14. |
| E06 | Lặp luồng kiểm tra và quay lại ở năm chiều rộng, kiểm bàn phím và lỗi theo U06. |

Sau duyệt khóa commit, chốt ADR và khai báo test trong `backend/FoMart.Tests`, `frontend/tests` trước mã tính năng. Chạy xUnit, Vitest, Playwright, đối chiếu SQL bằng kết nối riêng, ghi RED và GREEN theo nhóm. Hồi quy bán, hủy, nhập, kiểm kê, thẻ kho và báo cáo. Dùng Chrome DevTools kiểm network và console, Computer Use duyệt bố cục. Ghi Not run cho thiết bị, máy quét thật, camera hoặc trợ năng chưa kiểm chứng. Không ghi vào dữ liệu kinh doanh.
