# Sơ đồ workflow theo module

## Ca bán và bàn giao

Theo [quy tắc D1–D5](sales-shifts-test-plan.md) và [kết quả kiểm thử](sales-shifts-test-results.md). Cần V011 trước khi triển khai API.

1. Từ Bán hàng, chọn Ca của tôi → Mở ca khi có mạng. Khi chưa mở, hóa đơn vẫn ghi nhận ngoài ca. Mỗi tài khoản chỉ có một ca mở trên mọi thiết bị.
2. Kiểm tra người bán, tiền mặt, chuyển khoản đã nhận và mã đơn chờ. Đồng bộ đơn đang lưu trên từng máy trước khi bàn giao. Nếu máy khác mở hoặc đóng ca trong lúc bán, tải lại và kiểm tra ca trước khi gửi lại giỏ.
3. Chọn Đóng ca, soát số liệu và xác nhận. Chủ tiệm có thể vào Tất cả nhân viên, chọn Đóng hộ và ghi lý do. Nếu đơn thay đổi trước khi chốt, xem lại số mới.
4. Đối chiếu Khi bàn giao với Hiện tại trong lịch sử. Xem các đơn gửi muộn, bị hủy hoặc được thanh toán sau đó. Chủ tiệm xem riêng doanh thu ngoài ca theo ngày nhận tiền tại Việt Nam.

## Thu tiền mặt khi quầy đã mở mất mạng

Theo [ADR 0017](adr/0017-offline-sales.md), [kế hoạch](offline-sales-test-plan.md) và [kết quả](offline-sales-test-results.md).

1. Đăng nhập và mở Bán hàng khi có mạng. Đợi hiện giờ cập nhật danh mục. Chỉ dùng dữ liệu có tuổi tối đa 24 giờ.
2. Khi quầy báo mất mạng, tìm hoặc quét hàng trong danh mục lưu trên máy. Kiểm tra hạn thực tế trước khi thu với hàng quản lý hạn. Không nhận chuyển khoản trên quầy mất mạng.
3. Thu tiền mặt, kiểm tra tiền thối. Chỉ chuyển sang giỏ mới khi có thông báo đã lưu trên máy. Nếu ghi lỗi, giữ giỏ, kiểm tra tiền đã thu và bộ nhớ trước khi thao tác lại.
4. Khi có mạng, mở Bán hàng bằng đúng tài khoản để gửi các khoản còn chờ. Trường hợp chưa rõ kết quả do mất phản hồi sẽ tra theo ID. Không thu lại. Các mục bị từ chối cần được đối chiếu, không xóa dữ liệu trình duyệt.
5. Máy chủ kiểm tra người lập, nội dung, giá, đơn vị, vị trí và kho. Ghi doanh thu tiền mặt ngoại tuyến theo thời điểm thu. Trừ kho theo tình trạng lúc gửi, áp dụng chuyển kho, cảnh báo tồn âm và kiểm hạn như UC-05.
6. Nếu hóa đơn còn trên máy, chọn **Xem chi tiết** để đối chiếu mã đầy đủ, phương thức, các dòng và tiền khách đưa (nếu có). Tên hàng lưu tại quầy từ lúc thu. Với bản cũ thiếu tên, tra theo mã đơn vị. Chênh lệch giá và quy đổi hiển thị theo danh mục còn hạn trên máy. Danh mục này có thể chậm hơn máy chủ.
7. Khi đã xử lý nguyên nhân, chọn **Thử đồng bộ lại**. Hóa đơn ngoại tuyến giữ nguyên mã và giá lúc bán. Khoản chưa rõ kết quả từ lần bán trực tuyến chỉ được tra cứu. Nếu vẫn bị từ chối, giữ bản trên máy để chủ tiệm đối chiếu, không tạo hóa đơn thay thế.

Có thể mở lại quầy `/` khi trình duyệt đã lưu ứng dụng và phiên còn hạn. Lần đầu đăng nhập cần có mạng. Chưa dùng để thu tiền thật. Xem [cách cài đặt, xuất Excel và phần chưa kiểm thử](phase-6-acceptance.md).

### Chủ tiệm duyệt hóa đơn tiền mặt ngoại tuyến

1. Dùng cùng trình duyệt, hồ sơ và địa chỉ quầy đã lưu đơn. Khi có mạng, chủ tiệm đăng nhập và vào **Nhân viên → Duyệt hóa đơn ngoại tuyến trên máy này**. Danh sách gồm khoản bị từ chối và khoản chưa gửi của nhân viên bị khóa. Khoản trực tuyến chưa rõ phản hồi chỉ được tra cứu qua tài khoản gốc.
2. Mở chi tiết và đối chiếu mã, người bán, từng món, giá và tiền thực thu với sổ ca. Không dựa riêng vào dữ liệu trên máy. Nếu khớp, ghi lý do, xác nhận và bấm **Duyệt và ghi nhận**. Không thu tiền lần nữa.
3. API `POST /api/sales/offline/approve` chỉ cho chủ tiệm ghi nhận thay khi tài khoản bị khóa hoặc giá thay đổi. Giá khác hiện tại phải có trong lịch sử của đơn vị vào thời điểm bán hoặc 24 giờ trước đó. Thay đổi quy đổi, vị trí, hàng ngừng bán hay thiếu kiểm tra hạn vẫn chặn. Nếu không có ngoại lệ, dùng đồng bộ thông thường.
4. Giữ mã, người bán và giờ thu ban đầu. Ghi người duyệt, giờ và lý do vào `sales.offline_approvals` cùng giao dịch trừ kho. Khi mất phản hồi, tải lại và đối chiếu cùng mã. Không tạo hóa đơn mới. Bản trên máy chỉ được dọn khi phản hồi xác nhận đã thanh toán và khớp dữ liệu.

## Tự xác nhận chuyển khoản qua SePay

**25/12/2026 · Duyệt D1–D7 tại adc6e0b.** Triển khai trên nhánh feature/sepay sau khi PR #53 merge tại b81a34a. [Kế hoạch](sepay-test-plan.md), [ADR 0016](adr/0016-sepay.md) và [kết quả](sepay-test-results.md). Cần V009, mặc định tắt. Thu ngân có thể xác nhận thủ công.

```mermaid
flowchart TD
  A[Hóa đơn chờ và VietQR] --> B[Thu ngân kiểm tra tiền và xác nhận tay]
  A --> C[SePay gửi webhook khi tiệm bật]
  C --> D{Chữ ký và dữ liệu hợp lệ?}
  D -->|Không| E[Từ chối và giữ nguyên sổ]
  D -->|Có| F{Tiền vào đúng tài khoản và ID mới?}
  F -->|Không| G[Không ghi thêm hoặc báo xung đột ID]
  F -->|Có| H{Khớp duy nhất hóa đơn chờ?}
  H -->|Không| I[Chủ đối soát hoặc xem xét hoàn]
  I -->|Gán khoản chưa khớp hợp lệ| J{Đủ tiền?}
  H -->|Có| J
  J -->|Không| K[Hiện số thiếu và giữ chờ]
  J -->|Có| L{Chỉ còn hàng hết hạn?}
  B --> L
  L -->|Có| M[Chờ người bán kiểm hàng]
  M -->|Đã kiểm| N[Chốt bán và trừ kho một lần]
  L -->|Không| N
  N --> O[Phát tín hiệu sau commit và đọc lại theo quyền]
```

## Đồng bộ tồn kho và hóa đơn chờ giữa các máy

**24/12/2026 · Đã duyệt D1–D6 tại cc3f1bb.** Đã merge qua PR #53 tại `b81a34a`. Xem [kế hoạch](realtime-sync-test-plan.md), [ADR 0015](adr/0015-realtime-sync.md) và [kết quả, phạm vi còn lại](realtime-sync-test-results.md). Tự xác nhận qua SePay thuộc [ADR-0004](adr/0004-sepay-transfer-confirmation.md).

```mermaid
flowchart TD
  A[Máy A ghi chứng từ] --> B{Giao dịch đã commit và có thay đổi?}
  B -->|Không| X[Không phát tín hiệu]
  B -->|Có| C[Phát cờ tồn hoặc hóa đơn cho phiên hợp lệ]
  C --> D[Máy B đọc lại dữ liệu theo quyền hiện tại]
  E[Kết nối lại hoặc đến kỳ đối chiếu] --> D
  D --> F{Phiên vẫn đúng và còn hiệu lực?}
  F -->|Có| G[Cập nhật màn hình, giữ giỏ và bản nháp]
  F -->|Không| H[Bỏ phản hồi cũ, dừng kết nối cũ]
```

**21/12/2026 · UC-11, NFR-09, tự khóa phiên.** Đã duyệt [kế hoạch D1–D6](idle-lock-test-plan.md) tại `6db4262`. Xem [ADR-0013](adr/0013-idle-lock.md) và [kết quả, giới hạn nghiệm thu](idle-lock-test-results.md).

```mermaid
flowchart TD
  A[Đăng nhập thành công] --> B[Nhận hạn từ máy chủ]
  B --> C{Đến hạn?}
  C -->|Có| L[Ẩn dữ liệu, xóa phiên và cache riêng]
  C -->|Chưa| D{Còn tối đa 30 giây?}
  D -->|Có| W[Cảnh báo mất thay đổi chưa lưu]
  W -->|Khóa ngay hoặc hết hạn| L
  W -->|Tiếp tục| V{Máy chủ chấp nhận hoạt động?}
  D -->|Chưa| E[Theo dõi hoạt động]
  E -->|Thao tác người dùng| V
  E -->|Thời gian trôi hoặc tải nền| C
  V -->|Có| B
  V -->|Phiên bị từ chối| L
  V -->|Mất mạng, giữ hạn cũ| C
  L --> R[Đăng nhập lại hoặc đổi ca]
  R -->|Xác thực thành công| A
```

**20/12/2026 · UC-11, cấu hình cửa hàng.** Chủ tiệm mở `/cai-dat/cua-hang` từ menu bên hoặc Tổng quan. Đã triển khai thông tin công khai, VietQR, hai ngưỡng ngày và quyền xem giá nhập. Xem [kế hoạch](store-settings-test-plan.md), [ADR-0012](adr/0012-store-settings.md) và [kết quả cùng các bước chưa nghiệm thu](store-settings-test-results.md).

```mermaid
flowchart TD
  O[Chủ tiệm mở Cửa hàng] --> L[Đọc cấu hình và phiên bản]
  L --> E[Sửa thông tin, VietQR, ngưỡng hoặc quyền]
  E --> V{Dữ liệu hợp lệ?}
  V -->|Không| E
  V -->|Có| C[Đối chiếu thay đổi nhạy cảm nếu có]
  C -->|Hủy| E
  C -->|Lưu| W{Phiên bản còn đúng?}
  W -->|Không| R[Thông báo xung đột và cho tải lại]
  R --> L
  W -->|Có| S[Lưu một lần và làm mới dữ liệu liên quan]
```

**20/12/2026 · UC-11, phần nhân viên.** Đã duyệt [kế hoạch](staff-management-test-plan.md) tại `8aa9340`. Xem [quyết định về phiên](adr/0011-staff-sessions.md) và [kết quả kiểm thử](staff-management-test-results.md). Cấu hình cửa hàng và tự khóa khi không dùng thuộc phần sau.

```mermaid
flowchart TD
  O[Chủ tiệm mở Nhân viên] --> L[Tìm theo tên, điện thoại và trạng thái]
  L --> N[Thêm bằng tên, SĐT và PIN]
  N --> S[Nhân viên đăng nhập hoặc đổi ca]
  L --> V{Phiên bản còn đúng?}
  V -->|Không| R[409, tải lại trước khi sửa]
  V -->|Có| C{Thao tác}
  C -->|Đổi tên| K[Giữ phiên và chứng từ]
  C -->|Khóa hoặc đặt lại PIN| X[Thu hồi phiên trong cùng giao dịch]
  C -->|Mở khóa| S
  X --> A[Máy cũ phải đăng nhập lại khi gọi API]
```

Tại **Nhân viên**, có thể gõ `do my hanh` để tìm Đỗ Mỹ Hạnh hoặc dán số dạng `0901 234-567`. Kết quả vẫn theo bộ lọc trạng thái đang chọn.

Từ 01/12/2026, module mới phải được duyệt test case/fixture/expected trước implementation theo [quy trình phát triển](dev-workflow.md). Lãi gộp PR #25, Bán chạy PR #27 và Hàng tồn lâu PR #29 đã merge; develop xác minh tại `d487318`. Giá trị tồn kho được duyệt bằng yêu cầu “Hãy thực hiện” ngày 09/12/2026, khóa [IV-D1…D5/expected/wireframe](inventory-value-test-plan.md) tại `72810e3`; triển khai trên `feature/report-inventory-value`. Xem [bằng chứng API/component/CUA/E2E và giới hạn](inventory-value-test-results.md). Đã xác minh ngày 09/12/2026: PR #30 merge `ac86051`, PR #31 merge vào develop `7fede87`; CI push/PR head `7a86f28` success. Local develop đã đồng bộ; giữ nguyên các giới hạn nghiệm thu browser. Hoàn tất module mới trước khi bổ sung test toàn bộ module cũ; chỉ hồi quy trực tiếp liên quan. Module mới sau Giá trị tồn kho là Tổn thất, phải lập bộ test để duyệt trước code.

**Tiến độ ngày 12/12/2026.** Giai đoạn 4 đã merge 8 phần báo cáo vào `develop`. Tổn thất #33 tại `3d0b3ce`, V005 đã áp dụng trên FoMart ngày 09/12, không seed hoặc backfill. Tỷ lệ ghi nhận đã merge kế hoạch #34 tại `09c7e63` và triển khai #35 tại `8915697`. Kế hoạch được duyệt tại `e5c24d7`, có test riêng `37b1008` và `8e0768e` trước code. Giữ nguyên [giới hạn kiểm thử Tổn thất](loss-test-results.md) và [Tỷ lệ ghi nhận](recording-rate-test-results.md), gồm các ca trình duyệt và trợ năng chưa nghiệm thu đầy đủ.

**Gợi ý đặt hàng** theo UC-03 bước 1–2, SC-09 và BR-17. Đã merge [kế hoạch](order-suggestions-test-plan.md) qua PR #36 và triển khai qua PR #37 tại `c8c28ed`. Chủ tiệm xem `/dat-hang/goi-y` qua `GET /api/purchase-orders/suggestions`. Xem [ADR-0008](adr/0008-order-suggestions.md) và [kết quả cùng giới hạn nghiệm thu trình duyệt](order-suggestions-test-results.md).

**Lập phiếu đặt hàng** theo UC-03 bước 3–5 đã merge [kế hoạch 63c19d5](purchase-orders-test-plan.md) qua PR #38 tại `7222908`. Xem [quy tắc xác nhận](adr/0009-purchase-order-confirmation.md) và [kết quả RED và GREEN](purchase-orders-test-results.md). Đã merge [PR #39](https://github.com/lhknguyen15/FoMart/pull/39) tại `49e04ba` với danh sách /dat-hang, lập phiếu /dat-hang/tao và chi tiết /dat-hang/:id. Xác nhận một nhà cung cấp mỗi lần, tra cứu khi mất phản hồi và chỉ chép tin khi chủ tiệm yêu cầu. Cần V006 trước khi chạy API mới. Chưa áp dụng vào FoMart thật hoặc nghiệm thu trình duyệt. Phần nhận theo phiếu và đối chiếu thuộc UC-04.

## Luồng hàng tổng quát

```mermaid
flowchart LR
  NCC[Nhà cung cấp] -->|Nhập hàng| KHO[Kho sau]
  KHO -->|Chuyển kho| KE[Kệ bán]
  KE -->|Bán hàng| KH[Khách hàng]
  KHO --> HUY[Xuất hủy: bể, hư, hết hạn]
  KE --> HUY
  KK[[Kiểm kê định kỳ: điều chỉnh sai lệch chưa biết]] -.-> KHO
  KK -.-> KE
```

Tiệm chỉ có một vị trí thì kho sau và kệ bán là một, bước chuyển kho biến mất.

## 13.1. Danh mục sản phẩm (UC-01)

Chủ tiệm mở **Danh mục** tại `/danh-muc` hoặc chọn **Quản lý danh mục** trong Tồn kho trên điện thoại.

1. Tìm theo tên hoặc mã vạch. Chọn **Quét mã** để mở sản phẩm có sẵn. Chỉ khi API trả 404 mới mở biểu mẫu tạo với mã đã quét.
2. Tạo sản phẩm với đơn vị cơ sở, giá, mức tồn tối thiểu, quản lý hạn dùng, nhóm hàng và nhà cung cấp mặc định. Lưu rồi mở lại sản phẩm để chọn **Đơn vị và giá bán**. Thông tin chung và từng đơn vị được lưu riêng.
3. Chọn đơn vị để sửa, đổi đơn vị nhập mặc định hoặc ngừng dùng đơn vị phụ. Đơn vị cơ sở luôn có hệ số 1. Khi máy chủ cảnh báo giá, kiểm tra lại rồi chọn **Xác nhận giá và lưu** nếu phù hợp.
4. Xem biểu đồ và số lượng theo vị trí trong chi tiết sản phẩm. Dùng **Xuất tệp** để tải toàn bộ danh mục Excel hoặc bảng giá PDF của sản phẩm đang bán. Cả hai dùng đơn vị cơ sở, không giới hạn theo ô tìm kiếm. PDF cần mạng và không có số liệu giá vốn.

### Nhóm hàng, nhà cung cấp và vị trí kho (UC-02)

Chọn mục tương ứng trong **Danh mục**. Bấm một dòng để sửa. Bỏ chọn **Đang sử dụng** để ngừng dùng, giữ lịch sử. Nếu cần thay kệ mặc định, tạo kệ rồi mở lại để chọn **Kệ bán mặc định**. Chỉ ngừng dùng vị trí cũ sau khi chuyển hết hàng. Tồn tổng bằng 0 vẫn có thể còn số dư ở từng lô, máy chủ kiểm tra khi lưu.

```mermaid
flowchart TD
  A[Quét mã vạch] --> B{Mã đã có?}
  B -->|có| C[Mở sản phẩm để sửa]
  B -->|chưa| D[Tạo sản phẩm]
  D --> E[Khai báo đơn vị: hệ số, mã, giá]
  E --> F{Giá đơn vị lớn hợp lý?}
  F -->|quá cao| G[Cảnh báo, xác nhận]
  F -->|hợp lý| H[Lưu, ghi lịch sử giá]
  G --> H
  C --> H
```

Đã có giao dịch thì khóa hệ số quy đổi (BR-12).

## 13.2. Đặt hàng và nhập hàng (UC-03, UC-04)

[Nhận hàng theo phiếu](order-receiving-test-results.md) trên feature/order-receiving dùng [ADR-0010](adr/0010-order-receiving.md). Nháp không giữ chỗ. Hủy hợp lệ tính lại lượng đã nhận cùng lúc đảo kho.

```mermaid
flowchart TD
  A[Gợi ý đặt hàng] --> B[Lập phiếu đặt - chưa đổi tồn]
  B --> C[Gửi NCC qua Zalo]
  C --> D[Nhà cung cấp giao]
  D --> D1{Nhận theo phiếu?}
  D1 -->|Có| D2[Chọn đơn mở và vị trí nhận]
  D1 -->|Không| E[Quét mã, nhập số lượng, giá]
  D2 --> E
  E --> F{Có quản lý hạn dùng?}
  F -->|có| G[Nhập hạn dùng, số lô]
  F -->|không| H{Có đơn đặt?}
  G --> H
  H -->|Có| I[Xem lại từng mặt hàng, xác nhận phần thừa]
  H -->|Không| K[Hoàn tất và kiểm tra cảnh báo hạn]
  I --> K
  K --> J[Tạo lô, cộng tồn, ghi stock_moves và cập nhật đơn nếu có trong một giao dịch]
```

Có thể bắt đầu thẳng từ "Nhà cung cấp giao" mà không cần phiếu đặt. Giá vốn quy về đơn vị cơ sở (BR-11).

Khi nhập trực tiếp, nhân viên và chủ tiệm có thể tạo nhanh sản phẩm từ mã chưa có. Giá bán chờ chủ tiệm duyệt. Chỉ chủ tiệm được gán nhà cung cấp trên phiếu làm nhà cung cấp mặc định của sản phẩm. Tạo xong, người nhận nhập số lượng và lưu dòng riêng. Nếu nhận theo đơn, mã chưa có phải được kiểm tra hoặc nhập trên phiếu riêng. Phiếu còn thiếu giá nhập chưa thể hoàn tất.

## 13.3. Bán hàng (UC-05)

```mermaid
flowchart TD
  A[Quét mã / nút nhanh] --> B{Mã đã có?}
  B -->|chưa| C[Tạo nhanh sản phẩm]
  B -->|có| D[Thêm vào giỏ]
  C --> D
  D --> E{Còn món?}
  E -->|còn| A
  E -->|hết| F{Thanh toán?}
  F -->|tiền mặt| G[Bấm Xong]
  F -->|chuyển khoản| H[Hiện mã VietQR]
  H --> I[Bấm Đã nhận]
  G --> J[Lưu hóa đơn, trừ kho FEFO - đổi tồn]
  I --> J
  J --> A
```

Tồn không đủ không chặn bán: tự chuyển kho (BR-18) hoặc đánh dấu "cần kiểm kê" (BR-01). Khách chưa chuyển khoản xong thì giữ giỏ ở trạng thái "chờ thanh toán".

### Sửa số lượng trong giỏ (UC-05)

Chạm số giữa hai nút trừ và cộng để nhập từ 1 đến 9.999, kiểm tra thành tiền rồi chọn **Cập nhật** hoặc nhấn Enter. **Thôi** hoặc Escape giữ số cũ. Khi đang sửa, quầy tạm bỏ qua mã quét mới. Nút thùng rác bỏ cả dòng, kể cả khi có nhiều món. Sau khi đổi số lượng, kiểm tra lại cảnh báo hạn dùng trước khi thanh toán.

### Nút bán nhanh (UC-01, UC-05, UC-11)

1. Chủ tiệm mở **Cửa hàng → Nút bán nhanh**, nhập từ hai ký tự tên hoặc mã vạch và chọn sản phẩm đang hoạt động. Mỗi sản phẩm có tối đa một nút.
2. Dùng **Lên**, **Xuống**, **Gỡ** rồi **Lưu nút bán nhanh**. Thao tác lưu độc lập với biểu mẫu thông tin cửa hàng. Thu gọn giữ bản nháp trong trang. Chuyển trang trước khi lưu sẽ mất chỉnh sửa.
3. Nếu danh sách đã đổi trên máy khác, tải lại để bắt đầu từ thứ tự mới. Gỡ hàng đã ngừng bán trước khi lưu. Gỡ nút không xóa sản phẩm. Lưu danh sách trống để ẩn lưới.
4. Mở lại **Bán hàng** khi có mạng và đợi giá cập nhật. Mỗi lần chạm thêm một đơn vị cơ sở. Chạm lại tăng số lượng. Lưới dùng danh mục của phiên bán trên máy, tự cập nhật sau mỗi 5 phút khi có mạng. Khi ngoại tuyến, chỉ dùng danh mục còn hạn 24 giờ. Máy chưa đồng bộ sẽ chưa thấy thay đổi.
5. Thanh toán trực tuyến gửi giá của các dòng đã khai báo để máy chủ so với giá hiện hành. Nếu giá thay đổi, kiểm tra lại giỏ với khách trước khi thu.

### Mã vạch mới tại quầy (UC-01, UC-05)

1. Khi có mạng, quét mã chưa có. Chọn **Tạo nhanh sản phẩm** để khai báo tên, đơn vị và giá hoặc **Bán như hàng chưa khai báo** để nhập tay. Khi ngoại tuyến chỉ có cách nhập tay cho mã lạ.
2. **Tạo và thêm vào giỏ** tạo sản phẩm có một đơn vị cơ sở, hệ số 1 và trạng thái `incomplete`. Quầy thêm một món theo đơn vị máy chủ trả về. Nếu mã đã được tạo ở quầy khác, đóng biểu mẫu và quét lại. Hủy giỏ không xóa sản phẩm đã tạo.
3. Có thể bán ngay và quét lại mã trong khi chờ chủ tiệm duyệt. Chưa nhập kho thì áp dụng quy tắc lô tạm và kiểm kê. Danh mục ngoại tuyến cần cập nhật trước khi nhận mã mới.
4. Chủ tiệm mở **Tồn kho → Trạng thái sản phẩm → Chờ duyệt giá**, chọn sản phẩm, đối chiếu mã, đơn vị và giá rồi bấm **Duyệt giá**. Máy chủ chỉ chuyển sang `active` khi sản phẩm còn chờ và giá đơn vị cơ sở vẫn khớp. Nếu giá thay đổi, tải lại để kiểm tra. Nút duyệt không sửa giá và không thay đổi hóa đơn trước đó.

### Tra cứu tồn kho và hóa đơn (SC-06, SC-04)

- **Tồn kho** cho phép kết hợp nhóm hàng, trạng thái bán và tình trạng tồn với tên hoặc mã vạch. **Quét mã** điền mã vào ô tìm, giữ các bộ lọc còn lại. Nếu không tìm thấy hàng, thử xóa bộ lọc rồi quét lại.
- **Hóa đơn** cho phép chọn người bán theo tên và mã tài khoản, kể cả người đã bị khóa từng lập hóa đơn. Danh sách người bán chỉ trả mã và tên. Có thể kết hợp với trạng thái, hình thức và ngày bán. Khi nhập mã hóa đơn, hệ thống tìm trên mọi ngày. Xóa mã để trở về ngày đã chọn.
- Bộ lọc được lưu trong địa chỉ trang. Mở chi tiết rồi quay lại bằng liên kết về danh sách để giữ lựa chọn. Chọn **Xóa bộ lọc** để khôi phục mặc định.

### Bỏ hóa đơn chờ và hủy hóa đơn đã thu tiền (UC-06)

- **Bỏ** trong danh sách chờ chỉ áp dụng khi hóa đơn vẫn chờ chuyển khoản. Nếu có khoản tiền đã ghi nhận, kiểm tra giao dịch và xác nhận trước khi bỏ. Khoản cần hoàn được chuyển sang đối soát, hệ thống không tự trả tiền.
- Nếu quầy khác vừa thu tiền hoặc giao dịch SePay đã thay đổi, máy chủ trả 409 và quầy tải lại dữ liệu. Đọc thông báo kèm mã hóa đơn trước khi thao tác tiếp.
- Chỉ chủ tiệm được mở chi tiết hóa đơn đã thanh toán, chọn **Hủy hóa đơn**, nhập lý do và xác nhận hủy. Hàng được cộng lại vào đúng lô trên kệ. Phiếu chuyển tự động trước đó vẫn được giữ.
- Quầy mới gửi `expectedStatus` và phiên bản giao dịch đã thấy (`expectedPaymentVersion`) khi bỏ hóa đơn chờ. API vẫn nhận yêu cầu chỉ có lý do từ phiên bản cũ. Cần cập nhật và tải lại tất cả các quầy để áp dụng kiểm tra trên mọi máy.

## 13.4. Chuyển kho (UC-07)

Khi quét liên tiếp, đợi quầy tra cứu xong tất cả các mã rồi kiểm tra số lượng. Trong lúc chờ, quầy vẫn nhận mã mới và tạm khóa đổi vị trí, đảo chiều và **Kiểm tra phiếu**.

**21/12/2026 · Đã duyệt D1–D7 tại f8f4db8.** Đã triển khai SC-11 và tự bù khi thanh toán theo BR-18 trên nhánh tính năng. Xem [kế hoạch](stock-transfers-test-plan.md), [ADR 0014](adr/0014-stock-transfers.md) và [kết quả còn chờ nghiệm thu](stock-transfers-test-results.md).

```mermaid
flowchart TD
  A[Chọn nơi đi và nơi đến] --> B[Chọn gợi ý, quét mã hoặc tìm sản phẩm]
  B --> C[Nhập số lượng và kiểm tra phiếu]
  C --> D{Đủ tất cả các dòng khi xác nhận?}
  D -->|Có| E[Phân bổ FEFO hoặc FIFO, ghi phiếu và cặp xuất nhập cùng lô]
  D -->|Không| F[Không ghi phiếu, báo thiếu để sửa]
  F --> C
  E --> G[Cập nhật thẻ kho hai vị trí và gợi ý]
```

Chỉ hiện khi có từ hai vị trí đang dùng (BR-16). Luồng đề xuất khi bán hàng như sau.

```mermaid
flowchart TD
  A[Thu tiền mặt hoặc xác nhận đã nhận chuyển khoản] --> B{Kệ thiếu và kho sau còn hàng dùng được?}
  B -->|Có| C[Tạo phiếu tự bù phần thiếu trong giới hạn tồn kho sau]
  B -->|Không| D[Áp dụng quy tắc bán tại kệ]
  C --> D
  D --> E{Bán thành công?}
  E -->|Có| F[Ghi nhận cùng giao dịch, đánh dấu cần kiểm kê nếu còn thiếu]
  E -->|Không| G[Hoàn tác cả bán và chuyển]
```

## 13.5. Xuất hủy (UC-08)

Khi mở từ **Hạn dùng**, kiểm tra lại vị trí, lô và số lượng. Quầy tải đủ các trang tồn của sản phẩm. Nếu lô đã hết hàng tại vị trí đã chọn, hãy chọn lại lô hoặc chủ động chọn **Để hệ thống chọn (hạn sớm nhất)**. Không thể thêm dòng vượt tồn của lô hoặc vị trí. Trong lúc tra mã tiếp theo, quầy tạm khóa nút gửi phiếu.

```mermaid
flowchart TD
  A[Lô sắp/đã hết hạn] --> C[Chọn lô, số lượng, lý do]
  B[Quét hàng bể, hư] --> C
  C --> D{Chủ tiệm lập?}
  D -->|có| E[Trừ tồn, ghi tổn thất - đổi tồn]
  D -->|không| F[Chờ chủ duyệt]
  F --> G{Duyệt?}
  G -->|duyệt| E
  G -->|từ chối| H[Hủy phiếu, giữ tồn]
```

## 13.6. Kiểm kê (UC-09)

Quét mã để đưa con trỏ vào ô của đơn vị vừa quét. Dòng chưa đếm có các ô trống. Nhập ít nhất một số trước khi lưu, nhập **0** nếu không còn hàng. Nếu đếm nhiều đơn vị, quầy cộng theo hệ số của từng đơn vị và chỉ lưu tổng quy đổi. Ví dụ 2 thùng 24 chai và 3 chai lẻ được lưu thành 51 chai. Dùng **Đánh dấu chưa đếm** để bỏ kết quả đã lưu.

```mermaid
flowchart TD
  A[Tạo phiếu kiểm kê] --> B[Chốt số hệ thống - người đếm không thấy]
  B --> C[Đếm mù, nhập số đếm]
  C --> D[Gửi phiếu]
  D --> E[Tính chênh lệch - BR-19]
  E --> F{Có lệch?}
  F -->|có| G[Chủ gán nguyên nhân]
  F -->|không| O{Chủ tiệm gửi?}
  O -->|có| I[Đóng phiếu, cập nhật ngày kiểm kê]
  O -->|không| P[Chờ chủ duyệt dù không lệch - BR-21]
  P --> I
  G --> H[Điều chỉnh tồn - đổi tồn]
  H --> I
```

Nguyên nhân: âm → bán không ghi nhận / thất thoát / không rõ; dương → nhập hàng chưa ghi. Chênh lệch = số đếm − (số hệ thống lúc tạo phiếu + biến động trong lúc đếm).

Chi tiết triển khai: [ADR-0005](adr/0005-stock-count-snapshots-and-lot-reconciliation.md). Duyệt chỉ áp dụng chênh lệch đã chốt khi gửi, giữ giao dịch phát sinh sau đó. Bù lô âm và cân bằng giữa các lô bằng sổ `count_adjust`, tổng cân bằng giữa lô bằng 0. Giữ cờ cần kiểm kê nếu vị trí khác còn âm. Dòng chưa đếm phải được chọn bỏ qua rõ ràng, không tự coi là 0.

## 13.7. Tổng quan và báo cáo doanh thu (UC-10, SC-05/14)

### Xuất thẻ kho

Chủ tiệm mở **Tồn kho → Chi tiết sản phẩm → Thẻ kho** và chọn **Xuất thẻ kho Excel** khi đã có biến động. Tệp gồm toàn bộ lịch sử theo thứ tự mới nhất trước, kể cả các trang chưa mở. Các cột tăng, giảm và tồn sau tính theo đơn vị cơ sở ghi ở trang **Thông tin**. Tệp không chứa giá vốn. Nếu số biến động hoặc dòng mới nhất khác màn hình, hoặc dữ liệu giữa các trang bị trùng hay thiếu, hãy tải lại trang trước khi xuất lại.

### Xem doanh thu

```mermaid
flowchart TD
  A[Chủ tiệm mở Tổng quan] --> B[Doanh thu hôm nay và việc cần xử lý toàn tiệm]
  B --> C[Mở Báo cáo doanh thu]
  C --> D[Chọn khoảng ngày hoặc preset]
  D --> E{Ngày hợp lệ và tối đa 366 ngày?}
  E -->|không| F[Báo lỗi tại bộ lọc]
  F --> D
  E -->|có| G[Quy đổi ngày Việt Nam thành khoảng UTC]
  G --> H[Lọc hóa đơn paid theo paid_at, một snapshot]
  H --> I[Tổng doanh thu, tiền mặt và chuyển khoản]
  I --> J{Cách xem}
  J -->|theo ngày| K[Từng ngày, gồm ngày 0, chia trang 31 dòng]
  J -->|theo người lập| L[Nhóm theo created_by, giữ tài khoản đã khóa]
  H --> M{Không có hóa đơn?}
  M -->|có| N[Thông báo không có hóa đơn trong khoảng]
```

Báo cáo chỉ đọc, không đổi tồn. Hai đầu khoảng ngày đều bao gồm; hóa đơn chờ/đã hủy không cộng. Hủy sau thanh toán điều chỉnh doanh thu ngày nhận tiền gốc, không tạo doanh thu âm ở ngày hủy. Nhân viên là người lập hóa đơn, không phải người xác nhận chuyển khoản. Quy ước chi tiết ở UC-10 trong [spec](spec.md).

## 13.8. Giá trị tồn kho hiện tại (UC-10, SC-14)

```mermaid
flowchart TD
  A[Chủ tiệm mở Giá trị tồn kho] --> B[Chọn sản phẩm, vị trí hoặc nhóm hàng]
  B --> C[Đọc stock khác0, cost lô và metadata trong một snapshot]
  C --> D[Cộng qty có dấu nhân cost biết được theo mỗi scope]
  D --> E{Scope có dòng costNULL?}
  E -->|có| F[Giá trị đầy đủ chưa xác định, giữ phần đã biết vốn]
  E -->|không| G[Giá trị đầy đủ bằng phần đã biết vốn]
  F --> H[Round mỗi scope và tính bù trên mọi nhóm trước phân trang]
  G --> H
  H --> I[Hiện tổng toàn tiệm, nhóm và cảnh báo âm/thiếu vốn]
  I --> J[Làm mới sau nhập, bán, hủy hoặc kiểm kê]
  J --> C
```

Không định giá lại lô hết hạn, không bỏ inactive/tồn âm/netqty0 và không bù costNULL từ lô khác. Counts sản phẩm của các vị trí có thể trùng nhau; không cộng thành tổng tiệm. [Kế hoạch khóa](inventory-value-test-plan.md), [kết quả thực thi](inventory-value-test-results.md).

## 13.9. Tổn thất (UC-10, SC-14)

```mermaid
flowchart TD
  A[Chủ tiệm chọn khoảng ngày duyệt Việt Nam] --> B[Đọc một snapshot dòng đã duyệt trước T]
  B --> C[Xuất hủy: expired, broken, damaged, other]
  B --> D[Kiểm kê diff âm: loss, unknown, other]
  D --> E{Có primary snapshot hợp lệ?}
  E -->|có| F[Dùng vốn biết và lượng chưa biết trước normalize]
  E -->|không có| G{Legacy chỉ moves âm đúng lượng và metadata?}
  E -->|snapshot sai| H[Toàn dòng thiếu căn cứ: known0, fullNULL]
  G -->|có| I[Dùng giá vốn snapshot của moves]
  G -->|không| H
  C --> J[Đối chiếu moves xuất hủy]
  J --> K[Nhóm lý do, sản phẩm hoặc vị trí]
  F --> K
  I --> K
  H --> K
  K --> L[Round từng scope, bù mọi nhóm trước paging]
  L --> M[Hiện tổng, phân nguồn, thiếu vốn và thiếu căn cứ riêng]
```

Khi duyệt mọi diff âm, lưu snapshot primary cùng transaction với moves/approval trước cân bằng lô. Cặp cân bằng lượng0 không phải tổn thất. Không backfill/reprice lịch sử. Không cộng số chứng từ các nhóm thành toàn kỳ. [ADR-0006](adr/0006-count-primary-loss-snapshots.md), [test plan](loss-test-plan.md), [kết quả](loss-test-results.md).
