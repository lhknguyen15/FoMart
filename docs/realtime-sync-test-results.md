# SignalR · Bằng chứng kiểm thử

24/12/2026 · [Kế hoạch D1–D6](realtime-sync-test-plan.md) duyệt tại cc3f1bb. [ADR 0015](adr/0015-realtime-sync.md). Nhánh feature/realtime-sync từ develop 597cca7. Chỉ dùng SQL Server tạm, không tạo migration.

## Trình tự

- RED tại 2185fb6. Hai ca kết nối hợp lệ nhận 404, khách và token sai nhận 401. Playwright đạt 45 ca cũ, hai ca mới thiếu trạng thái kết nối và nút làm mới. Vitest chưa nạp được component mới, chưa phải bằng chứng kiểm tra hành vi.
- 97ef2e4 bổ sung tình huống bộ phát ném lỗi. Trước khi xử lý lỗi sau commit, API chuyển kho trả 500 thay vì 201. 5b974eb tái hiện việc hủy nhầm tra mã vạch khi có sự kiện tồn.
- GREEN tại 23c2f1b. 7/7 xUnit, 231/231 Vitest toàn frontend và 47/47 ca Playwright bộ chính, gồm hai ca SignalR. Đã giới hạn cảnh báo cho các màn hình liên quan và chỉ hủy truy vấn đang hiển thị để giữ thao tác quét. jsdom dùng bộ giả lập kết nối. Chrome dùng hub thật.
- Bổ sung tại 66925a7. Chạy lại riêng nhóm SignalR đạt 8/8 xUnit, 6/6 Vitest. Dùng báo cáo CI cho tổng hồi quy ở đầu nhánh, gồm cả nhóm Cửa hàng chạy riêng.

## Đối chiếu

| Phạm vi | Đã kiểm tra |
|---|---|
| A01–A02, A05 | Xác thực, thông báo chỉ gồm hai cờ. Hai phiên cùng xác nhận một hóa đơn chờ nhận 200 và 409. Tồn tổng từ 15 còn 7 sau khi tự bù và trừ bán. |
| A03–A04 | Nhập thêm 6 vào kho rồi hủy đưa tồn kho sau từ 12 lên 18 rồi về 12. Từ chối và duyệt xuất hủy, kiểm kê bằng tồn rồi duyệt giảm 1. Kệ cuối còn 1, sổ khớp. Kiểm tra gửi lại phiếu, chuyển thiếu, ép lỗi SQL và bỏ chờ. |
| A06 | Cố tình làm bộ phát lỗi sau commit. Phiếu chuyển trả 201, gửi lại trả 200, kho sau còn 8 và chỉ gọi bộ phát một lần. |
| A07–A08 | So sánh hạn phiên trước và sau tin nền. Thu hồi khi có GET đang đợi. Năm tài khoản nhận cờ cho hai hóa đơn và mười lượt chuyển. Mỗi tài khoản đọc lại kệ 10, kho 2. |
| U01–U04 | Nút làm mới, kết nối lại, đối chiếu sau 30 giây, gộp cờ, giữ focus và giá trị nhập, bỏ phản hồi trễ, giữ lượt quét, ngừng khi đăng xuất. |
| E01–E02 | Hai phiên Chrome. Tạo chờ qua API, thu ngân bấm Đã nhận tiền, trang tồn máy khác cập nhật 15 → 7. Chủ hủy qua API, trang trở về 15. Từng bước chờ giao diện tối đa 3 giây. Kiểm API cuối có kệ 8 và kho 7. |
| E03, E05 | Chặn đường dẫn thương lượng kết nối, xác nhận nút làm mới gọi GET thành công bằng Enter. Bỏ chặn và chờ kết nối lại. Kiểm nút cao tối thiểu 48 px và độ rộng trang tại 320, 390, 768, 1024, 1440 px. |
| Chrome DevTools | Kiểm tra trang Tồn kho của cửa hàng E2E riêng. Kết nối online, negotiate và polling HTTP 200, không có tham số access_token trên các URL hub quan sát được, console không có lỗi hay cảnh báo. |

## Chưa nghiệm thu đủ

- Chưa đo độ trễ từng máy với năm người dùng, chưa thực hiện toàn bộ E01–E02 qua ba giao diện độc lập. Chưa đo riêng tín hiệu của phiếu nhập liên kết đơn đặt hàng.
- Chưa chạy trọn E04 đổi tài khoản giữa phiên có tín hiệu và giỏ thật. Các ca tự khóa, đổi ca và thu hồi phiên đã kiểm riêng. Chưa mô phỏng mất mạng toàn tab trong lúc có giao dịch mới.
- Chưa kiểm tra zoom 200%, trình đọc màn hình, điện thoại và máy quét vật lý.

Chạy lại với Docker bằng `dotnet test backend/FoMart.Tests --filter FullyQualifiedName~RealtimeTests`. Trong frontend chạy `npm test -- tests/realtime.component.test.tsx` và `npm run test:e2e`. Không lưu JWT trong báo cáo.
