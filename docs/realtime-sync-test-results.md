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

## Bổ sung ngày 24/12/2026

- RED tại `a0e84ba`. Khi trình duyệt phát sự kiện mất mạng nhưng lượt đọc SignalR chưa đóng, không tìm thấy cảnh báo có vai trò `status`. Vitest đạt 6/7.
- Bổ sung Playwright tại `fdda3e5`. Bản sửa `b15b7da` theo dõi trạng thái mạng của trình duyệt riêng với trạng thái hub. Vitest đạt 7/7, ESLint đạt trên ba tệp liên quan. Bộ chính trên Chrome cục bộ đạt 51/51, gồm 6 ca SignalR. Lượt chạy cục bộ bắt đầu trong khi bổ sung test. Dùng CI trên đầu nhánh để kiểm tra lại toàn bộ mã đã commit.

| Ca | Quan sát trên Chrome với SQL Server tạm |
|---|---|
| E01 và E02 | Ba phiên độc lập. B chọn 8 hộp sữa, tạo hóa đơn chuyển khoản 80.000đ trên giao diện. A thấy hóa đơn mà ô tìm kiếm vẫn giữ focus. A xác nhận, B thấy đã thanh toán, C thấy tổng còn 7. C hủy trên giao diện, B thấy đã hủy. API xác nhận kệ và kho lần lượt là 3/12, 0/7 và 8/7. Các bước chờ đồng bộ sau thao tác dùng giới hạn 3 giây. |
| E03 | Hai lần chuyển 4 hộp trên hai bộ dữ liệu riêng. Một lần chặn kênh SignalR, lần khác ngắt mạng cả phiên Chrome quan sát. Sau khi nối lại, giao diện và API cùng cho kết quả 7/8. |
| E02 và E04 | A giữ giỏ 2 gói bánh khi B tạo rồi bỏ hóa đơn chờ. Tồn sữa vẫn 3/12. Chủ khóa A, máy A quay về đăng nhập. B đăng nhập bằng PIN trên máy đó, kết nối lại và thấy giỏ trống. |

## Đối chiếu sổ kho, độ trễ và hạn phiên

Ngày 24/12/2026, commit `ea00a8a`, Chrome cục bộ qua Vite và Kestrel, SQL Server tạm. Bộ chính đạt 53/53, trong đó có 8 ca SignalR. Không có ca bỏ qua.

- E01–E02. Trong lượt chạy ba phiên, GET thẻ kho của chủ sau khi xác nhận có đúng bốn dòng ngoài hai phiếu nhập ban đầu. Chuyển 5 hộp lô W từ kho lên kệ, trừ 3 K và 5 W tại kệ. Sau khi hủy, API thẻ kho giữ bốn dòng này và thêm hai dòng hoàn đúng 3 K và 5 W tại kệ.
- A08. Năm tài khoản trên năm phiên Chrome cùng máy. Hai nhân viên bán tiền mặt lần lượt 1 và 2 hộp. Chủ chuyển 10 lần, mỗi lần 1 hộp. Tổng thời gian từ trước lần bán đầu đến khi kiểm tra xong năm màn hình là 2.535 ms. Mỗi màn hình có 12 GET sản phẩm, 12 GET theo lô và 12 GET thẻ kho trong lượt đo. Sau khi đóng bốn phiên, API vẫn trả kệ 10, kho 2. Có 10 mã phiếu khác nhau và mỗi mã có đúng một cặp xuất, nhập.

| Phiên | Chủ | Nhân viên 1 | Nhân viên 2 | Nhân viên 3 | Nhân viên 4 |
|---|---:|---:|---:|---:|---:|
| Từ phản hồi ghi cuối đến khi Playwright xác nhận tồn đúng (ms) | 217 | 226 | 200 | 325 | 324 |

Đây là thời gian quan sát bằng đồng hồ đơn điệu của tiến trình Playwright, gồm cả thời gian kiểm tra DOM. Một lượt đo trên cùng máy chưa đại diện cho năm thiết bị qua Wi-Fi ở tiệm.

- E04. Giỏ có 2 gói bánh, đặt tự khóa 1 phút. Trong lúc thu ngân không thao tác, chủ tạo rồi bỏ 5 hóa đơn chờ. Hạn do API trả về giữ nguyên qua cả 5 vòng. Không có yêu cầu gia hạn từ trình duyệt. Trang đăng nhập xuất hiện sau hạn ước tính 7 ms, phiên cũ trả 401. Tài khoản khác đăng nhập thấy giỏ trống. Đã khôi phục thời gian tự khóa trên cửa hàng thử.

Trong [CI của PR tại ea00a8a](https://github.com/lhknguyen15/FoMart/actions/runs/51623316105), JUnit ghi nhận 53/53 ca chính và 10/10 ca cửa hàng. A08 trên Chromium lần lượt mất 489, 267, 235, 86 và 199 ms. Số GET mỗi loại lần lượt là 5, 7, 6, 6 và 6 theo từng phiên. E04 không gia hạn, độ lệch 2 ms.

**A03 tại `d11bdfe`.** Nhóm RealtimeTests đạt 9/9 trên SQL Server tạm. Với phiếu nhập liên kết đơn đặt hàng, nhân viên nhận cờ tồn bật và cờ bán tắt sau khi hoàn tất và sau khi hủy. Kệ vẫn 3, kho sau từ 12 lên 18 rồi trở lại 12. Đơn từ nhận đủ 6 trở về đã đặt, số đã nhận bằng 0. Đối chiếu sổ kho không có chênh lệch ở cả hai bước.

## Từ tín hiệu đến giao diện và thao tác ở mức zoom 200%

Ngày 24–25/12/2026. Tại `f3e0e61`, bộ chính đạt 54/54 ca cục bộ. Trong ca E01–E02, Playwright quan sát phản hồi long polling và thứ tự gửi GET trên quầy nhận. Mỗi bước yêu cầu đúng một thông báo DataChanged với hai cờ dự kiến, sau đó mới tính GET tương ứng trả 200. Không ghi URL kết nối hoặc thông tin phiên.

| Thao tác | Quầy nhận | Cờ tồn / bán | Dữ liệu đọc lại |
|---|---|---|---|
| B tạo hóa đơn chờ | A | Tắt / Bật | Danh sách chờ chứa đúng ID mới |
| A xác nhận | B và C | Bật / Bật | B đọc chi tiết đã thanh toán, C đọc thẻ kho có đúng hai dòng chuyển và hai dòng bán theo lô |
| C hủy | B | Bật / Bật | Chi tiết hóa đơn đã hủy |

E05 chạy Chromium đi kèm Playwright bằng hồ sơ tạm. Tiện ích chỉ dùng trong kiểm thử đặt zoom của tab ở mức 200%. Cửa sổ 1440 × 1000 có chiều rộng hiển thị 720 CSS px. Khi chặn hub, kiểm tra cảnh báo trong cây trợ năng, Tab, Shift+Tab, Escape, Enter gọi GET, giữ focus và không tràn ngang. Kiểm tra nút làm mới và hai nút thanh toán cao ít nhất 48 CSS px. Muốn chạy cục bộ cần cài Chromium bằng `npx playwright install chromium` trong frontend kể cả khi dùng Chrome cho các ca khác.

Ảnh ban đầu cho thấy nút nổi React Query Devtools che mép phải nút Chuyển khoản. Kiểm tra chính giữa nút không phát hiện được. Tại `b651458`, thêm hai điểm cách mép 16 CSS px, E05 thất bại đúng tại nút Chuyển khoản, 53 ca khác đạt. Bản sửa `1efce46` chỉ bật công cụ khi chạy dev với `VITE_QUERY_DEVTOOLS=true` trong `frontend/.env`. Khi chạy lại, xem JUnit của đầu nhánh và ảnh cục bộ `frontend/test-results/**/zoom-200.png`.

## Chưa nghiệm thu đủ

- Chưa kiểm tra bằng trình đọc màn hình thực tế, điện thoại và máy quét vật lý. Cây trợ năng chỉ xác minh nội dung hiển thị cho công nghệ hỗ trợ.

Chạy lại với Docker bằng `dotnet test backend/FoMart.Tests --filter FullyQualifiedName~RealtimeTests`. Trong frontend chạy `npm test -- tests/realtime.component.test.tsx` và `npm run test:e2e`. Không lưu JWT trong báo cáo.
