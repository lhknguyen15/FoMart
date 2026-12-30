# Giai đoạn 6 — PWA và xuất Excel

Cập nhật ngày 26/12/2026. Bản triển khai đang chờ nghiệm thu. Xem [rà soát UC-01 đến UC-11 và thử tải API](phase-6-review.md). Chưa dùng để thu tiền thật khi còn thiếu nghiệm thu đối soát ngoại tuyến.

## Cách sử dụng

1. Triển khai bản build qua HTTPS. API của nhánh này cần V009 cho SePay. PWA và Excel không thêm migration.
2. Khi có mạng, đăng nhập, mở Bán hàng và đợi “Giá cập nhật”. Dùng mục cài đặt ứng dụng của trình duyệt nếu có. Khi cập nhật phiên bản, đồng bộ hết đơn rồi đóng tất cả cửa sổ FoMart và mở lại khi có mạng.
3. Khi mất mạng, chỉ mở lại quầy tại `/` trên trình duyệt đã lưu ứng dụng và phiên. Cần còn hạn phiên, còn hạn xác thực do máy chủ cấp và danh mục tối đa 24 giờ để bán. Không đăng nhập mới ngoại tuyến. Chỉ thu tiền mặt. Chuyển khoản đang chờ chỉ cho xem. Không xóa dữ liệu trình duyệt khi còn đơn chờ gửi. Xem [quy trình đối soát](module-workflows.md).
4. Chủ tiệm dùng **Xuất toàn bộ danh mục Excel** ở danh sách hàng để lấy mỗi sản phẩm một dòng theo đơn vị cơ sở, kể cả hàng ngoài bộ lọc. Dùng **Xuất Excel** ở Tổng quan, Doanh thu, Lãi gộp, Bán chạy, Bán chậm, Giá trị tồn kho, Hao hụt và Tỷ lệ ghi nhận theo bộ lọc báo cáo. Bảo vệ tệp tải xuống vì có thể chứa giá vốn và số liệu kinh doanh.
5. Với báo cáo nhiều trang, ứng dụng tải các trang theo bộ lọc và kiểm tra tổng số dòng cùng mã trùng. Các trang có thể được đọc ở các thời điểm khác nhau. Nếu số liệu vừa thay đổi, làm mới và xuất lại.

## Đã kiểm tra tại máy phát triển

- Build frontend thành công, tạo manifest và service worker. ESLint đạt trên cấu hình Vite, IdleGuard và hai tệp xử lý xuất Excel.
- Playwright trên Chrome với API giả và phiên còn hạn mở lại được quầy sau khi ngắt mạng. Không thấy URL API trong Cache Storage của lần chạy này.
- Tải được tệp danh mục. Kiểm tra XML trong XLSX cho thấy mã vạch `00123456789` giữ số 0 đầu và tên `=1+1` là văn bản.
- Kết quả trước đó của phần bán ngoại tuyến được lưu [riêng](offline-sales-test-results.md). Không chạy lại toàn bộ các module cũ tại máy trong đợt này.

### Đối chiếu hóa đơn còn trên máy

Ngày 25/12/2026, 13 kiểm thử Vitest trong receipt-review, offline-queue và offline-sales đạt. Hai trường hợp mới kiểm tra hiển thị chênh lệch giá, quy đổi, tiền thối, giữ nội dung gửi đi và đọc hóa đơn cũ thiếu tên. Nhãn hàng lưu riêng trong IndexedDB, không gửi thêm trường lên API.

## Chưa kiểm thử hoặc chưa nghiệm thu

- [ ] Mở chi tiết trên điện thoại, thử hóa đơn dài, hai tab cùng đồng bộ, nâng cấp từ dữ liệu IndexedDB thật và đối chiếu lại khi thay đổi giá trên máy chủ.

- [ ] Cài và mở độc lập trên Android, iPhone, máy quầy. Nâng phiên bản khi nhiều tab đang bán, kiểm tra bàn phím, trình đọc màn hình và máy quét thật.
- [ ] Mở lại khi phiên hết hạn, đổi người dùng, thu hồi quyền, sai đồng hồ và danh mục ở mốc 24 giờ. Kiểm tra mất điện, đầy bộ nhớ và khôi phục đơn.
- [ ] Đối chiếu tám báo cáo trong Excel và LibreOffice với nguồn, gồm dữ liệu nhiều trang thay đổi trong lúc tải, thiếu giá vốn, số lớn và quyền nhân viên.
- [x] Đo API tìm kiếm, tra mã, bán tiền mặt và đồng bộ với 5.000 sản phẩm bổ sung và 5 tài khoản đồng thời trên SQL Server tạm. Xem [số đo và giới hạn](phase-6-review.md).
- [ ] Đo từ lúc quét đến khi giỏ hiển thị và thời gian thu tiền tại tiệm. Chưa kiểm chứng webhook SePay thật qua HTTPS hay khôi phục từ bản sao lưu.
- [ ] Thử duyệt ngoại lệ trên quầy thật sau đổi ca, hai tab gửi đồng thời, mất kết nối sau khi ghi và ranh giới 24 giờ của lịch sử giá. Kiểm tra quyền SQL bằng tài khoản ứng dụng và diễn tập nâng cấp từ bản V009 có dữ liệu.

### Duyệt ngoại lệ ngày 25/12/2026

Đã triển khai [quy trình duyệt](module-workflows.md#chủ-tiệm-duyệt-hóa-đơn-tiền-mặt-ngoại-tuyến). Cần V010 cho API duyệt. Trên SQL Server Testcontainers, 25 kiểm thử OfflineSaleTests đạt, gồm từ chối nhân viên duyệt, sai quy đổi, giá thiếu lịch sử, ghi đúng giá cũ, duyệt lại cùng mã và giữ người bán bị khóa. Kiểm thử giao diện dùng API giả và IndexedDB giả. Đã áp dụng V010 trên database FoMart của máy phát triển ngày 25/12/2026, kiểm tra checksum, khóa ngoại và quyền cấm sửa, xóa nhật ký.

### Tạo nhanh tại quầy ngày 25/12/2026

Đã bổ sung [tạo nhanh và duyệt giá](module-workflows.md#mã-vạch-mới-tại-quầy-uc-01-uc-05) trên schema hiện tại. Kiểm thử API trên SQL Server riêng đã kiểm tra phân quyền, giới hạn dữ liệu tạo nhanh, trùng mã, giá cũ và duyệt lặp. Kiểm thử giao diện dùng API giả cho luồng thêm vào giỏ và chủ tiệm duyệt giá.

- [ ] Quét bằng máy thật, hai quầy cùng tạo một mã, mất phản hồi ngay sau khi lưu và kiểm tra bố cục trên điện thoại.
- [ ] Chạy liên tục từ tạo nhanh qua bán hàng, ghi lô tạm, duyệt giá và cập nhật danh mục ngoại tuyến trên quầy thứ hai.

### Nút bán nhanh ngày 25/12/2026

Đã nối [cấu hình và lưới bán nhanh](module-workflows.md#nút-bán-nhanh-uc-01-uc-05-uc-11) qua cột quick_button_order của V001. Không thêm migration. Đã chạy 26 kiểm thử API trên SQL Server Testcontainers và 20 kiểm thử frontend. Phạm vi mới gồm quyền lưu của chủ tiệm, trùng mã sản phẩm, thứ tự cũ, hoán đổi, xóa cả lưới, giữ bản nháp khi thu gọn và thêm hàng hai lần khi mất mạng.

- [ ] Hai chủ tiệm bấm lưu cùng thời điểm, thử với 5.000 sản phẩm và kiểm tra tốc độ mở quầy trên thiết bị thật.
- [ ] Kiểm tra bố cục màn hình nhỏ, tên hàng dài, bàn phím, trình đọc màn hình và chuyển giữa hai máy khi máy thứ hai chưa cập nhật giá.
- [ ] Đối chiếu giá đổi giữa lúc chọn món và thanh toán trực tuyến. Thử chuỗi lưu cấu hình, cập nhật danh mục, ngắt mạng, bán và đồng bộ hóa đơn trên cùng trình duyệt thật.

### Tra cứu tồn kho và hóa đơn ngày 25/12/2026

Đạt kiểm thử API SaleSellerTests trên SQL Server Testcontainers, 5 kiểm thử frontend trong ba tệp, build PWA và lint. Kiểm tra với API giả trên Chrome ở 360 px và 1280 px cho thấy có thể chọn và xóa nhóm hàng hoặc người bán, không tràn ngang. Vitest kiểm tra mã UPC, kết hợp bộ lọc, người bán trùng tên, trở lại danh sách khi sản phẩm không còn và khôi phục ngày sau khi xóa mã hóa đơn.

- [ ] Kiểm tra camera, máy quét thật và thao tác quay lại bằng trình duyệt di động.
- [ ] Kiểm tra xuyên suốt giao diện tới SQL Server với nhiều trang dữ liệu, người bán đã khóa và nhóm hàng đã ẩn.

### Quản lý danh mục UC-01 và UC-02 ngày 25/12/2026

Chủ tiệm vào [Danh mục](module-workflows.md#131-danh-mục-sản-phẩm-uc-01). Frontend dùng React, Vite, Tailwind CSS, Lucide React, Iconsax, Radix Dropdown Menu, Recharts, pdfmake và write-excel-file. Không đổi schema. Chỉ tải trình tạo PDF khi cần xuất và không lưu trước thư viện này trong PWA.

Đạt 13 kiểm thử Vitest thuộc bốn tệp liên quan. Playwright trên Chrome với API giả đã tải PDF và Excel, kiểm tra chiều rộng trang 1280 px và 360 px, mở các biểu mẫu và xác nhận lại đơn vị hệ số 6 giá 65.000đ sau cảnh báo 409.

- [ ] Kiểm tra từ giao diện tới API và SQL Server riêng, gồm đổi nhà cung cấp, khóa hệ số sau giao dịch, chuyển kệ bán mặc định và vị trí có tồn nhiều lô bù trừ.
- [ ] Thử camera và máy quét thật, nhập trùng mã từ hai thiết bị, mất kết nối lúc lưu, điều hướng bằng bàn phím và trình đọc màn hình.
- [ ] Đối chiếu PDF và Excel với danh mục nhiều trang, kiểm tra in tiếng Việt, ngắt dòng tên dài và mức dùng bộ nhớ trên điện thoại.

## UC-04 · Tạo nhanh khi nhập hàng trực tiếp

Trước khi sửa, Vitest tái hiện hai lỗi. Nhân viên không mở được biểu mẫu tạo nhanh và nút hoàn tất vẫn bật khi phiếu trực tiếp thiếu giá nhập. Sau khi sửa, cả 13 ca trong receiving-quick, order-receiving và till-product đều đạt. Hai ca TillProductTests chạy với SQL Server riêng đều đạt, gồm phân quyền nhà cung cấp, trạng thái chờ duyệt và phản hồi 409 khi hoàn tất thiếu giá. Build và lint frontend đạt.

- [ ] Dùng Playwright với API và SQL Server riêng để kiểm tra từ lúc quét đến khi lưu dòng, bổ sung giá nhập, hoàn tất và đối chiếu tồn.
- [ ] Kiểm tra camera điện thoại và máy quét thật, quét liên tục, hai thiết bị cùng tạo một mã và mất kết nối lúc lưu.

## UC-05 · Sửa số lượng trong giỏ

Trước khi sửa, cả hai ca mới đều thất bại vì bấm số lượng chưa mở hộp thoại. Sau khi sửa, 12 ca Vitest trong cart-quantity, till-product, quick-buttons và offline-sales đều đạt. Build và lint đạt. Vite còn cảnh báo gói lớn hơn 500 kB.

Playwright trên Chrome với API giả ở 360 px và 1280 px đã kiểm tra chặn số 0, hủy bằng Escape, lưu 9.999 bằng Enter, tải lại vẫn giữ số lượng, trang không tràn ngang và xóa cả dòng.

- [ ] Kiểm tra máy quét thật và bàn phím số trên điện thoại trong lúc sửa.
- [ ] Kiểm tra với API và SQL Server riêng khi đổi số lượng sau cảnh báo hết hạn, thanh toán và đồng bộ ngoại tuyến.

## UC-06 và UC-07 · Thay đổi khi đang thao tác

Trước khi sửa, hai yêu cầu bỏ hóa đơn chờ đã trả 200 dù hóa đơn đã thanh toán hoặc mới nhận một phần tiền. Giao diện chuyển kho cũng cho kiểm tra phiếu khi chưa nhận kết quả quét. Sau khi sửa, 18 ca PaymentTests đạt trên SQL Server riêng. 10 ca Vitest thuộc sale-cancellation, stock-transfers, cart-quantity và till-product đạt. Build và lint đạt, Vite còn cảnh báo gói lớn hơn 500 kB.

- [ ] Thử hai quầy trên trình duyệt cùng thao tác với một hóa đơn, kiểm tra khi SePay báo tiền vào và khi mất mạng giữa lúc hủy. Cập nhật cả hai quầy để gửi trạng thái dự kiến.
- [ ] Thử máy quét thật với nhiều mã khi mạng chậm, kiểm tra đổi vị trí và đối chiếu tồn sau khi chuyển.

## UC-08 và UC-09 · Lô xuất hủy và số đếm thực tế

Trước khi sửa, bốn ca mới tái hiện lỗi chọn đơn vị khi quét, thiếu lô ở trang sau, lô điền sẵn không còn tồn và gửi phiếu trong lúc tra cứu. Sau khi sửa, 11 ca Vitest trong inventory-entry và stock-transfers đạt, gồm cả mở lại số đếm 0 và 51 chai. Build và lint đạt. Vite còn cảnh báo gói lớn hơn 500 kB.

Playwright trên Chrome với API giả ở 360 px và 1280 px đã kiểm tra chọn đúng lô trang hai, chặn thêm vượt tồn, thêm dòng hợp lệ, gõ mã để vào đúng ô đơn vị, khóa lưu khi chưa đếm và gửi số 0. Hai trang không tràn ngang trong các bước đã thử.

- [ ] Thử camera và máy quét thật khi mạng chậm, kiểm tra lô thay đổi giữa lúc lập và duyệt phiếu.
- [ ] Chạy xuyên suốt trên SQL Server riêng với sản phẩm có hơn 200 dòng tồn, nhiều vị trí, nhiều dòng hủy cùng lô và biến động trong lúc đếm. Đối chiếu sổ kho sau duyệt.

## UC-10 và UC-11 · Excel thẻ kho và tìm nhân viên

Trước khi sửa, kiểm thử xuất thẻ kho và tìm nhân viên không dấu đều thất bại. Sau khi sửa, 20 ca Vitest trong stock-card-export, staff-management, offline-sales và till-product đạt. Build và lint đạt. Vite còn cảnh báo gói lớn hơn 500 kB.

Playwright trên Chrome với API giả ở 360 px và 1280 px đã kiểm tra tìm tên không dấu, số điện thoại có khoảng trắng và dấu gạch nối, cùng việc xuất Excel từ thẻ kho. Đã đọc lại dữ liệu trong hai tệp XLSX, xác nhận đủ 31 biến động từ hai trang, đúng thứ tự chứng từ, tồn sau và mã lô 001.

- [ ] Chạy với API và SQL Server riêng trên thẻ kho lớn, có nhập, bán, chuyển kho và kiểm kê. Kiểm tra tải tệp khi quầy khác ghi thêm giao dịch.
- [ ] Mở tệp bằng Excel trên máy tính và điện thoại, kiểm tra tài liệu dài, hiển thị tiếng Việt và bộ nhớ.

## NFR-04 · Đo quầy bán trên trình duyệt ngày 30/12/2026

Chạy [MeasureTillBrowser](browser-testing.md#đo-thời-gian-bán-hàng-nfr-04) bằng Chrome trên máy phát triển, Vite preview, API thật và SQL Server tạm với 5.000 sản phẩm bổ sung. Hai chiều rộng chạy lần lượt. Mỗi lượt có năm hóa đơn một món và năm hóa đơn ba món. Cả 20 hóa đơn đều có đúng tổng tiền, đã thanh toán và giỏ được xóa. Đối chiếu sổ kho không có chênh lệch.

| Chiều rộng | Số mã | P95 vào giỏ | Chậm nhất vào giỏ | Số hóa đơn | Lâu nhất từ mã đầu đến bán xong |
| --- | ---: | ---: | ---: | ---: | ---: |
| 360 px | 20 | 48 ms | 52 ms | 10 | 1.322 ms |
| 1280 px | 20 | 56 ms | 60 ms | 10 | 394 ms |

Lần đầu Playwright gửi từng phím riêng, quầy 1280 px chỉ nhận phần cuối của một mã. Bộ nhận phím tách chuỗi sau khoảng nghỉ trên 50 ms. Lần đo trong bảng phát các sự kiện phím trong cùng một lượt xử lý JavaScript để loại độ trễ truyền phím của công cụ. Không sửa mã nhận diện máy quét. Thời gian vào giỏ bắt đầu khi ứng dụng nhận mã. Cả 40 mẫu dưới 300 ms và 20 lượt bán dưới 5 giây trong điều kiện này.

- [ ] Thử đầu đọc USB, Bluetooth và camera trên thiết bị thật. Kiểm tra trường hợp đứt chuỗi phím, kể cả khi phần cuối trùng mã sản phẩm khác. Đo lại ở mạng cửa hàng có nhiều quầy cùng bán.
