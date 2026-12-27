# Kế hoạch kiểm thử bán tiền mặt ngoại tuyến

25/12/2026 · Chờ duyệt D1–D7 và các ca bên dưới · Mốc khảo sát `develop` b81a34a. Đây là đề xuất, chưa chạy thử tính năng.

[UC-05, BR-01–12, BR-18, NFR-02–09](spec.md) · [Bán hàng](module-workflows.md#133-bán-hàng-uc-05) · [Khóa phiên](adr/0013-idle-lock.md) · [Đồng bộ giữa các máy](adr/0015-realtime-sync.md).

Mục tiêu đầu tiên của giai đoạn 6 là thu tiền mặt khi một quầy đã mở bị mất mạng. Sau khi kết nối lại, phải giải thích được từng khoản đã thu bằng một hóa đơn máy chủ hoặc một mục còn chờ xử lý. Khởi động ứng dụng khi mất mạng hoàn toàn thuộc đợt PWA tiếp theo.

## Căn cứ và rủi ro

- `frontend/src/stores/useCartStore.ts` giữ UUID v7 theo giỏ. `SalePage.tsx` giữ giỏ sau lỗi mạng. Giỏ có thể sửa, chưa phải chứng từ bất biến đã thu tiền.
- `SaleService.CreateAsync` hiện trả 200 nếu cùng ID và người lập, chưa đối chiếu nội dung. Mất phản hồi sau commit rồi sửa giỏ có thể khiến quầy tưởng giao dịch mới đã được ghi. Giá hàng khai báo lấy ở máy chủ, thời điểm trả tiền mặt hiện là lúc gửi.
- V001 đã có `is_offline`, `created_at`, `paid_at`, `synced_at`. Cần kiểm chứng việc lưu, trả về và báo cáo theo đúng thời điểm. Chưa quyết định migration. Chưa phụ thuộc thay đổi của PR #54/#55. Trước khi viết mã, đối chiếu lại nhánh đã merge, nhất là xử lý trừ kho và xác nhận tiền.

## Quyết định đề nghị duyệt

| ID | Hành vi và giới hạn |
|---|---|
| D1 | Trong phiên đã xác thực, hỗ trợ tiền mặt cho hàng có trong danh mục đã tải và dòng nhập tay theo UC-05. Mất mạng thì khóa tạo chuyển khoản, xác nhận tiền, hủy và nghiệp vụ ghi khác. Giữ giỏ và giải thích lý do. Mất SignalR khi HTTP vẫn hoạt động không kích hoạt bán ngoại tuyến. Không giả lập xác nhận SePay. |
| D2 | Lưu danh mục tối thiểu bằng Dexie/IndexedDB theo cửa hàng và tài khoản. Chỉ thay phiên bản sau khi tải đủ. Hiện giờ cập nhật và cảnh báo không kiểm tra được tồn, lô. Cho dùng bản đã tải trong phiên hợp lệ, đề xuất tối đa 24 giờ. Hết hạn hoặc chưa có bản đầy đủ thì giữ giỏ, chặn chốt ngoại tuyến. Với hàng quản lý hạn, yêu cầu xác nhận đã kiểm tra hạn thực tế trước khi thu. Xác nhận này không cấp quyền tự bán lô hết hạn khi đồng bộ. |
| D3 | Một lần thu dùng một UUID v7. Khóa nội dung ngay khi gửi. Chỉ báo “Đã lưu trên máy” và tạo giỏ mới sau khi giao dịch IndexedDB hoàn tất. Chống hai lần bấm, hai tab và dừng ứng dụng giữa ghi hàng đợi và xóa giỏ. Nếu POST trực tuyến mất phản hồi, giữ riêng trạng thái “Chưa rõ kết quả”, tra lại cùng ID trước khi gửi lại, không yêu cầu thu lần hai. Lỗi nghiệp vụ rõ ràng từ máy chủ không được đổi thành thành công ngoại tuyến. |
| D4 | Đồng bộ theo thứ tự lưu của từng tài khoản trên máy. Một lượt gửi tại một thời điểm giữa các tab, máy chủ vẫn chống trùng độc lập. Cùng người, ID và nội dung trả lại chứng từ cũ kể cả khi đã hủy. Khác nội dung hoặc khác người trả xung đột, không tiết lộ dữ liệu người khác. Chỉ xóa mục sau khi kiểm chứng kết quả đúng. Lỗi mạng, 429 hoặc 5xx thử lại có khoảng nghỉ tăng dần, tôn trọng Retry-After. Lỗi dữ liệu cách ly từng mục để hóa đơn khác vẫn đi tiếp. |
| D5 | Không âm thầm đổi giá khách đã trả. Máy chủ kiểm tra đơn vị, hệ số, giá, trạng thái và vị trí. Nếu khác bản đã bán, giữ nguyên bản trên máy ở “Cần xử lý”, chủ kiểm tra. Không tự nhận giá tùy ý từ client cho hàng khai báo. Khi đồng bộ dùng tồn hiện tại, chọn lô và tự chuyển kho theo BR-04/18. Nếu vẫn thiếu, cho âm, đánh dấu cần kiểm kê và cảnh báo chủ theo BR-01. Lô hết hạn cần xử lý riêng theo BR-05. Không sửa ngược sổ kho đã chốt. |
| D6 | Với hóa đơn tiền mặt ngoại tuyến, thời điểm lập và thu là lúc bán, thời điểm nhận là giờ máy chủ. Báo cáo doanh thu ghi ngày bán theo giờ Việt Nam. Sổ kho ghi lúc giao dịch đồng bộ được áp dụng. Giữ giới hạn lệch tương lai 5 phút, thời gian bất thường cần đối chiếu. Khi đồng bộ lại không cập nhật các mốc cũ. |
| D7 | Giữ nguyên thời hạn khóa phiên đã biết, không tự gia hạn khi ngoại tuyến. Khóa, hết hạn hoặc đổi người thì dừng gửi và ẩn dữ liệu cũ. Đăng nhập lại đúng người qua máy chủ mới tiếp tục. Không lưu PIN, khóa, token, giá vốn hay thông tin ngân hàng trong kho ngoại tuyến. Không tự xóa hóa đơn khi đăng xuất. Nếu tài khoản bị vô hiệu hóa, chủ cần quy trình khôi phục có kiểm soát trước khi triển khai thực tế. Người bán khác không nhận thay hàng đợi. |

### Xử lý ngoại lệ đề xuất cho D5 và D7

- Với khoản cần xử lý, hiện mã tạm, giờ bán, số tiền, nguyên nhân và nút thử lại có chủ đích. Nếu dữ liệu gốc hợp lệ trở lại thì gửi đúng nội dung và ID cũ. Không có nút xóa khoản đã thu hoặc chuyển người lập.
- Nếu giá thay đổi vĩnh viễn hoặc người lập bị vô hiệu hóa, không yêu cầu chủ đổi lại giá toàn cửa hàng hay mở lại tài khoản chỉ để gửi. Đề nghị tách luồng chủ duyệt ngoại lệ có lý do, giữ số tiền gốc, người lập, người duyệt và lịch sử vào phần tiếp theo trước khi chạy tại tiệm. Đợt đầu chỉ nghiệm thu trên dữ liệu thử.
- IndexedDB dùng chung trong cùng nguồn trình duyệt. Tách theo tài khoản ngăn hiển thị nhầm qua ứng dụng, không bảo đảm bí mật trước người có quyền truy cập hồ sơ trình duyệt. Xóa dữ liệu trình duyệt hoặc mất thiết bị có thể làm mất khoản chưa gửi. Hiển thị cảnh báo này khi còn hàng đợi.

## Dữ liệu thử và kết quả tính trước

Dùng SQL Server tạm và hồ sơ trình duyệt riêng. Mỗi ca tạo lại dữ liệu, trừ khi nêu rõ dùng nối tiếp. A và B là hai nhân viên, C là chủ. T là 23 giờ 58 phút ngày 24/12/2026 tại Việt Nam, dùng đồng hồ thử hoặc dịch cả bộ mốc cùng nhau.

| Bộ | Dữ liệu | Kết quả độc lập |
|---|---|---|
| F1 | Sữa 10.000đ/hộp, vốn 8.000đ. Kệ K có 3 hộp hạn T+5 ngày, kho W có 12 hạn T+10. A bán 8, khách đưa 100.000đ. | Tổng 80.000đ, thối 20.000đ, vốn 64.000đ, lãi 16.000đ. Chuyển 5 W từ kho sang kệ, bán 3 K và 5 W. Bốn dòng sổ ngoài nhập, còn 0 ở kệ, 7 ở kho. |
| F2 | Nước không quản lý hạn, kệ 30 lon, một thùng 24 lon giá 216.000đ. Thêm dòng tay 2 túi × 2.000đ. | Tổng 220.000đ, còn 6 lon. Dòng tay 4.000đ không trừ kho, không tự gán vốn bằng 0. |
| F3 | B bán 10 hộp từ tồn F1 ban đầu trong khi A mất mạng. Sau đó A gửi hóa đơn 8 hộp. | 15 − 10 − 8 = −3 toàn cửa hàng. Hai hóa đơn, tổng thu 180.000đ, sản phẩm cần kiểm kê, chủ thấy cảnh báo. |
| F4 | A đã thu F1. Trước khi nhận, lần lượt thử giá mới 12.000đ, ngừng đơn vị, đổi kệ mặc định hoặc chỉ còn lô quá hạn. | Không tự ghi thành 96.000đ. Giữ khoản 80.000đ có lý do cần xử lý. Không tạo hóa đơn, chuyển kho hoặc trừ kho dở dang từ A. |
| F5 | A thu F1 tại T, máy chủ nhận 00 giờ 03 ngày 25/12. | Lập và trả lúc 16:58 UTC ngày 24, nhận lúc 17:03 UTC ngày 24. Doanh thu ngày 24 tăng 80.000đ, ngày 25 tăng 0đ. |

## Luồng và wireframe

Từ màn hình bán đang mở, quét hoặc tìm hàng, kiểm tra tổng và chọn tiền mặt. Khi mất mạng, trạng thái đồng bộ luôn ở gần giỏ. Danh sách trên máy tách khỏi hóa đơn chờ chuyển khoản. Mã tạm không có tiền tố HD, không dùng làm nội dung chuyển tiền.

```text
Bán hàng                         [Chờ gửi 2]
Mất mạng · Giá cập nhật 23:50 ngày 24/12
Chưa kiểm tra được tồn và lô trên máy chủ
[Tìm theo tên hoặc gõ mã                  ]
Sữa hộp                  [−]  8  [+]   80.000đ
[ ] Tôi đã kiểm tra hạn dùng trên hàng
Tổng                                    80.000đ
Khách đưa 100.000đ             Thối 20.000đ
[Thu tiền mặt và lưu trên máy]  [Chuyển khoản 🔒]

Đã lưu trên máy · Chưa gửi
Mã tạm …A71B · 80.000đ              [Bán tiếp]

Hóa đơn trên máy · 2 chờ gửi · 1 cần xử lý
23:58   …A71B    80.000đ    Đang gửi
23:59   …B72C    20.000đ    Chờ gửi
00:01   …C73D    80.000đ    Giá đã đổi   [Xem]
Đã thu 80.000đ · Không thu lại · Báo chủ kiểm tra
[Thử đồng bộ lại]                     [Đóng]
```

## Ca kiểm thử API và dữ liệu

| ID | Thao tác | Điều kiện đạt |
|---|---|---|
| A01 D3–4 | Gửi F1, bỏ phản hồi sau commit, tra lại rồi gửi lại cùng ID. Gửi đồng thời từ hai tab. | Tạo lần đầu 201, lần trùng cùng nội dung trả 200 cùng mã. Một hóa đơn, một lần chuyển và trừ kho, không lỗi 500. |
| A02 D4 | Gửi lại ID đã ghi sau khi đổi số lượng, đơn vị, dòng tay, tiền khách đưa, phương thức hoặc người lập. Thử lại sau hủy. | Khác nội dung hoặc người trả 409, không lộ chi tiết người khác. Bản trùng của chứng từ hủy trả trạng thái hủy, không bán lại. |
| A03 D5 | Chạy F1, F2 rồi F3 độc lập. Hai quầy cùng gửi hai ID khác nhau với tổng 18 hộp. | Khớp tổng và tồn từng bộ. Tổng biến động bằng tồn theo vị trí, không trùng số chứng từ. Giá vốn phần chưa xác định được đánh dấu theo quy tắc hiện có. |
| A04 D2, D5 | Chạy từng biến thể F4. Thử đổi giá trên request, bỏ xác nhận hạn, sửa hệ số và dùng đơn vị sai. | Máy chủ từ chối hoặc trả xung đột có lý do. Dữ liệu máy chủ không thay đổi. Không dùng cờ kiểm tra cũ để xác nhận lô quá hạn. |
| A05 D6 | Chạy F5, gửi lại sau một ngày. Thử giờ máy chủ cộng đúng 5 phút và cộng 5 phút 1 giây. | F5 đúng hai ngày báo cáo. Không đổi giờ nhận khi lặp. Đúng ngưỡng cho qua, vượt ngưỡng trả 400. |
| A06 D3–4 | Gây lỗi SQL sau chuyển trước khi chốt, gửi lại sau khôi phục. | Lần lỗi không còn phiếu chuyển, dòng kho hoặc hóa đơn dở. Gửi lại đúng một lần theo F1. |
| A07 D7 | Phiên hết hạn, bị thu hồi, người dùng bị khóa hoặc sai cửa hàng. | Máy chủ không ghi. Không cấp quyền theo thông tin vai trò từ IndexedDB. Không đưa giá vốn vào dữ liệu cho nhân viên. |
| A08 D1, D3 | Bán trực tuyến với client cũ, VietQR, hủy, xác nhận tay và nếu đã merge thì webhook SePay. | Không đổi luồng hiện có. Phân biệt hóa đơn tiền mặt trên máy và hóa đơn chờ chuyển khoản. Yêu cầu chuyển khoản gắn cờ ngoại tuyến bị từ chối. |

## Ca component, lưu trữ và Playwright

Mỗi dòng cần kiểm thử logic hoặc component trước, sau đó chạy trình duyệt thật cho hành vi tương ứng. Dùng hai context độc lập cho hai quầy, hai tab chung context cho tranh chấp dữ liệu. Đối chiếu kết quả API và SQL từ máy chủ tạm.

| ID | Kịch bản | Điều kiện đạt |
|---|---|---|
| U01 / E01 | Tải danh mục nhiều trang, mất mạng giữa lần cập nhật, thử cả quầy mới và quầy có bản cũ. | Hiện tiến độ, trạng thái rỗng, lỗi và thử lại. Không trộn hai phiên bản. Quầy mới bị chặn có giải thích. Thử tuổi dữ liệu 24 giờ và quá 1 giây. |
| U02 / E02 | Ngắt mạng thật sau khi tải đủ. Tìm tên không dấu, quét mã, chọn thùng, thêm hàng tay, thu F1 và F2. | Tính đúng hai bộ, giỏ kế tiếp có ID mới. Mỗi khoản có mã tạm, không gọi mạng để tra giá. Không hiện mã HD hoặc báo đã đồng bộ sớm. Chặn chuyển khoản. |
| U03 / E03 | Nhấn hai lần, mở hai tab, hết dung lượng, IndexedDB không mở được, dừng tab sau khi ghi trước lúc xóa giỏ. | Tối đa một mục cho một giỏ. Lỗi ghi không xóa giỏ hay báo đã lưu. Khi mở lại có mạng, nhận diện giỏ đã thu trước khi cho phép thu tiếp. |
| U04 / E04 | Cắt phản hồi POST sau khi máy chủ đã ghi. Mất mạng trước khi gửi. Thử thêm lỗi nghiệp vụ trả 400/409. | Trạng thái phân biệt rõ ba trường hợp. Không tự đổi ID hoặc tự gửi giỏ đã sửa. Xác minh A01–02. |
| U05 / E05 | Nối mạng, bật hai tab cùng lúc. Mô phỏng 429, 503, ngắt giữa lần thử, phục hồi. Để F4 đứng trước F2. | Không gửi dồn. Tôn trọng thời gian chờ, chỉ thử lại lỗi tạm. F4 còn nguyên lý do và số tiền, F2 vẫn hoàn thành. Không xóa cả hàng đợi. |
| U06 / E06 | Khóa do không hoạt động, đổi ca A sang B, đăng nhập lại A. Thu hồi phiên từ quầy chủ. | B không đọc, gửi hay nhận khoản của A qua UI. Hàng đợi A còn nguyên sau khóa, chỉ gửi sau xác thực lại hợp lệ. Kiểm tra nội dung kho ngoại tuyến theo D7. |
| U07 / E07 | Ba quầy F3, theo dõi chủ C khi A đồng bộ, đối chiếu F5. Mất riêng SignalR. | C nhận cảnh báo, số liệu đúng sau cập nhật hoặc đọc lại. Không phát sinh hàng đợi chỉ vì hub ngắt. Không làm mất giỏ tại quầy B. |
| U08 / E08 | 320, 390, 768, 1024, 1440 px, zoom 200%, Tab, Enter, Escape, trình đọc màn hình. | Không che tổng và nút thu, nút chính ≥48 px. Không dùng riêng màu, thông báo đọc được, trả tiêu điểm khi đóng. Không đánh cắp tiêu điểm khi đồng bộ. |
| U09 / E09 | Danh mục 1.000 mã, máy quét bàn phím và camera, 1–3 mặt hàng. | Đo từ lúc nhận mã đến hiện giỏ dưới 300 ms. Kiểm tra mục tiêu khoảng 5 giây và tối đa 3 lần chạm với ca thường. Ghi riêng luồng cần kiểm hạn, thiết bị và số đo thực tế. |

## Điều kiện chuyển bước

1. Duyệt D1–D7 và phạm vi trên. Chốt cách xử lý thủ công khoản bị chặn, nhất là tài khoản bị khóa và giá thay đổi. Không cho phép nhân viên bỏ qua xung đột bằng việc đổi UUID. Không dùng dữ liệu thật khi chưa có quy trình xử lý khoản đã thu.
2. Khóa commit kế hoạch, chốt ADR, hợp đồng đọc danh mục và đồng bộ, kiểm tra schema, phạm vi quyền và dữ liệu lưu trên thiết bị dùng chung. Chỉ bổ sung migration khi có bằng chứng cần thiết.
3. Commit xUnit, Vitest và Playwright riêng trước mã tính năng. Phân biệt ca đang đạt với ca RED do thiếu hành vi. Sau GREEN chạy hồi quy bán, hủy, kho, báo cáo, phiên và SignalR. Lưu JUnit, chứng từ, số dòng sổ, ảnh và các ca chưa chạy. Không ghi token hoặc dữ liệu khách hàng vào bằng chứng.
