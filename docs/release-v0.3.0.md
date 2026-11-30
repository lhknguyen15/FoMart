# v0.3.0 – Giữ dữ liệu đúng

Trạng thái: đã phát hành [v0.3.0](https://github.com/lhknguyen15/FoMart/releases/tag/v0.3.0) ngày 30/11/2026. Người dùng đã merge PR #20 vào `develop` và PR #21 (`develop` → `main`); annotated tag trỏ tới commit `5c59e6454b5d3a4e0753c002f01fc9c5a1b434c7` trên `main`. Nội dung giai đoạn 3 đã vào `develop` qua PR #17, #18 và #19.

## Nội dung mới so với v0.2.0

- **Hạn dùng:** xem các lô quá hạn và sắp hết hạn còn tồn, lọc theo ngưỡng cảnh báo của cửa hàng; xem tổng số lô, số lượng và giá trị trong phạm vi quyền.
- **Xuất hủy:** mở phiếu điền sẵn từ lô cần xử lý hoặc quét/tìm sản phẩm. Chủ tiệm lập thì áp dụng ngay, nhân viên lập chờ duyệt; từ chối không đổi tồn, không cho hủy vượt tồn.
- **Kiểm kê:** chọn vị trí, nhóm hàng, gợi ý hoặc toàn bộ; nhập số đếm mù theo nhiều đơn vị. Phân biệt chưa đếm và đếm bằng 0; có thể bỏ qua dòng chưa đếm khi xác nhận rõ.
- **Duyệt chênh lệch:** chốt biến động khi gửi và gán nguyên nhân khi duyệt. Giao dịch bán/nhập phát sinh sau gửi phiếu được giữ nguyên; gửi/duyệt đồng thời không áp dụng hai lần.
- **Tồn âm và lô tạm:** bù lô âm trước, phần dương còn lại tạo lô điều chỉnh. Cân bằng giữa các lô bằng cặp sổ tổng 0, kể cả khi tổng tồn đã khớp số đếm.
- **Truy vết:** thẻ kho mở được phiếu xuất hủy và kiểm kê gốc.
- **Sửa lỗi giờ:** khôi phục UTC khi đọc `DATETIME2`, bao gồm nullable và projection DTO; JSON có `Z`, giao diện hiển thị đúng giờ Việt Nam.

## Nâng cấp và kiểm tra

- Kiểm kê và bản sửa UTC dùng schema hiện có; không có migration mới sau V004, không phải scaffold lại EF.
- Máy đã dùng v0.2.0 vẫn dùng các bước khởi động trong README. Máy mới chạy `database/migrate.ps1`; chỉ dùng `-Seed` cho môi trường dev/demo.
- Đăng nhập, mở `/han-dung`, `/xuat-huy`, `/kiem-ke`. Chủ tiệm và nhân viên có luồng duyệt khác nhau.
- API mới: `/api/disposals`, `/api/stock-counts`, `/api/stock/expiry-summary`. `GET /api/stock/ledger-check` phải trả mảng rỗng sau mọi nghiệp vụ.
- Build backend, frontend và lint đã qua khi bàn giao module. Ghi chú Inventory ghi nhận 16 kịch bản HTTP hạn dùng, 31 xuất hủy và 43 kiểm kê/UTC trên các database tạm riêng. Đây là kết quả ở từng lần triển khai, không phải bộ test CI chạy tự động.

## Giới hạn đã biết

- Review trực quan mới nhất của Kiểm kê chưa hoàn tất: Computer Use dừng vì không xác định chắc URL Chrome. Không có ảnh chụp mới cho module này; ảnh README hiện thuộc v0.2.0.
- Chưa kiểm thử tải phiếu 10.000 dòng hoặc kiểm kê trên điện thoại thật. UI chia trang nhưng API chi tiết vẫn tải toàn phiếu.
- Chưa có bộ test tự động trong repo; kịch bản HTTP trước đó nằm trong thư mục tạm.
- Bundle chính frontend vẫn có cảnh báo vượt 500 kB khi build.
- Chuyển kho, báo cáo, gợi ý đặt hàng, SignalR, SePay, PWA/offline và xuất Excel thuộc các giai đoạn tiếp theo.

## Trình tự phát hành

1. Merge nhánh `docs/release-v0.3.0` vào `develop` qua PR.
2. Mở PR `develop` → `main`, tiêu đề `release: v0.3.0 – Giữ dữ liệu đúng`. Dùng **Create a merge commit** theo Git flow hiện có.
3. Sau khi PR được merge, cập nhật `main`, kiểm tra commit và các kiểm tra phát hành. Review giao diện cần được thực hiện hoặc giới hạn trên phải được giữ rõ trong ghi chú phát hành.
4. Tạo annotated tag `v0.3.0` trên commit `main` vừa merge và push tag. Tạo GitHub Release từ tag đó, dùng nội dung mới và giới hạn ở file này; chỉ đính kèm ảnh chụp thực sự đã có.
5. Cập nhật trạng thái README từ “chuẩn bị” sang liên kết GitHub Release sau khi phát hành thực tế. Tiếp tục UC-10 trên nhánh `feature/report-overview` tách từ `develop`.

Không tạo tag trước bước 2: tag phải trỏ tới bản đã được merge vào `main`.

## Mô tả PR develop → main

```markdown
## Thay đổi

Hoàn tất phần triển khai giai đoạn 3: theo dõi hạn dùng, phiếu xuất hủy có duyệt và kiểm kê mù có tính biến động trong lúc đếm. Duyệt kiểm kê ghi chênh lệch qua sổ kho, bù/cân bằng lô âm và giữ các giao dịch phát sinh sau lúc gửi phiếu. Sửa lỗi thời gian UTC thiếu Z khi đọc SQL Server.

Liên quan: UC-08, UC-09, SC-12, SC-13, BR-02/13/19/21, NFR-08; ADR-0005. Không có migration mới.

## Kiểm tra

- Backend build, frontend build và lint đã qua khi bàn giao module.
- Các ghi chú Inventory ghi nhận 16 kịch bản HTTP hạn dùng, 31 xuất hủy, 43 kiểm kê/UTC trên database tạm; đối soát sổ kho khớp.
- Kiểm kê chưa hoàn tất review trực quan; Computer Use bị dừng. Không coi kết quả API là xác nhận giao diện hoặc kiểm thử tải.

Merge bằng Create a merge commit. Sau merge mới tạo tag v0.3.0 trên main.
```
