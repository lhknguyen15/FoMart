# Sơ đồ workflow theo module

Từ 01/12/2026, module mới phải được duyệt test case/fixture/expected trước implementation theo [quy trình phát triển](dev-workflow.md). Lãi gộp PR #25, Bán chạy PR #27 và Hàng tồn lâu PR #29 đã merge; develop xác minh tại `d487318`. Giá trị tồn kho được duyệt bằng yêu cầu “Hãy thực hiện” ngày 09/12/2026, khóa [IV-D1…D5/expected/wireframe](inventory-value-test-plan.md) tại `72810e3`; triển khai trên `feature/report-inventory-value`. Xem [bằng chứng API/component/CUA/E2E và giới hạn](inventory-value-test-results.md). Đã xác minh ngày 09/12/2026: PR #30 merge `ac86051`, PR #31 merge vào develop `7fede87`; CI push/PR head `7a86f28` success. Local develop đã đồng bộ; giữ nguyên các giới hạn nghiệm thu browser. Hoàn tất module mới trước khi bổ sung test toàn bộ module cũ; chỉ hồi quy trực tiếp liên quan. Module mới sau Giá trị tồn kho là Tổn thất, phải lập bộ test để duyệt trước code.

Trạng thái mới nhất: module Tổn thất, PR #33 đã merge vào develop `3d0b3ce`, CI sau merge success. V005 đã áp dụng vào database FoMart ngày 09/12/2026 theo yêu cầu người dùng; V001…V004 có sẵn, không seed/backfill, bảng/ràng buộc/quyền/checksum đã xác minh. Các mốc trong đoạn trên là lịch sử triển khai. Giữ nguyên [giới hạn nghiệm thu UI/E2E](loss-test-results.md), không chuyển case chưa chạy thành pass vì merge hoặc migrate.

Module **Tỷ lệ ghi nhận**: người dùng đã duyệt RR-D1…D5/fixture/expected/contract/wireframe tại `e5c24d7` bằng “Duyệt”. Test riêng `37b1008`/`8e0768e`, red hợp lệ trước code; triển khai trên `feature/report-recording-rate`, API `/api/reports/recording-rate`, UI `/bao-cao/ty-le-ghi-nhan`. Giá bán base hiện hành, paid_at/approved_at Việt Nam, thiếu giá hoặc mẫu số0 không trả tỷ lệ giả, tiền chuỗi/BigInteger, tổng+từng ngày và client paging31. Không migration mới. Hồi quy API263/263, bộ mới sau review48/48, frontend132/132; [bằng chứng và giới hạn UI/E2E](recording-rate-test-results.md). Đã kiểm một số vùng trên5viewport, chưa nghiệm thu đầy đủ zoom/keyboard/screen reader/API→browser; chưa coi module done hoặc đã merge. Kế tiếp gợi ý/phiếu đặt hàng sau bàn giao module này; chưa backfill module cũ.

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

```mermaid
flowchart TD
  A[Gợi ý đặt hàng] --> B[Lập phiếu đặt - chưa đổi tồn]
  B --> C[Gửi NCC qua Zalo]
  C --> D[Nhà cung cấp giao]
  D --> E[Quét mã, nhập số lượng, giá]
  E --> F{Có quản lý hạn dùng?}
  F -->|có| G[Nhập hạn dùng, số lô]
  F -->|không| H[Hoàn tất phiếu nhập]
  G --> H
  H --> I[Đối chiếu phiếu đặt - nếu có]
  I --> J[Tạo lô, cộng tồn, ghi stock_moves - đổi tồn]
```

Có thể bắt đầu thẳng từ "Nhà cung cấp giao" mà không cần phiếu đặt. Giá vốn quy về đơn vị cơ sở (BR-11).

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

## 13.4. Chuyển kho (UC-07)

```mermaid
flowchart TD
  A[Gợi ý cần chuyển] --> B[Chọn nơi đi, nơi đến]
  B --> C[Quét mã, số lượng]
  C --> D{Nơi đi đủ hàng?}
  D -->|đủ| E[Chuyển lô theo FEFO - đổi tồn]
  D -->|thiếu| F[Báo thiếu, sửa số lượng]
```

Chỉ hiện khi có từ 2 vị trí (BR-16). Bán hàng thiếu trên kệ cũng tự tạo phiếu này (BR-18).

## 13.5. Xuất hủy (UC-08)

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
