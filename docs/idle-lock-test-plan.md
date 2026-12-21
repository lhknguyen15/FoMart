# UC-11 · Tự khóa phiên khi không hoạt động

21/12/2026 · Nền `develop` tại `c3b9a8e` sau PR #45 và #46. **Chờ duyệt D1–D6, hợp đồng và kết quả kỳ vọng. Tất cả ca đều chưa chạy.**

[NFR-09 và UC-11](spec.md) · [Phiên nhân viên](adr/0011-staff-sessions.md) · [Cấu hình cửa hàng](adr/0012-store-settings.md) · [Quy trình](dev-workflow.md)

## 1. Hiện trạng và quyết định đề xuất

V001 đã có `core.stores.idle_lock_minutes` mặc định 15 và chỉ ràng buộc lớn hơn 0. Sau PR #46, PUT cấu hình vẫn bỏ qua trường này. Bảng `auth.refresh_tokens` chưa có mốc hoạt động. API hiện kiểm tra phiên theo sid cho staff. Trình duyệt lưu phiên, danh sách đổi ca và giỏ qua lần tải lại. Tự tải báo cáo và xoay token có thể diễn ra khi không ai ở quầy.

| ID | Đề xuất cần duyệt |
|---|---|
| D1 | Chủ tiệm đặt số phút nguyên 1–480 dùng chung cho cả chủ và nhân viên. Giữ mặc định 15. Không có nút tắt. Giới hạn 480 là đề xuất cho giao diện và API, cần rà dữ liệu cũ ngoài khoảng trước khi phát hành. |
| D2 | Hết hạn khi thời gian không dùng **lớn hơn hoặc bằng** ngưỡng. Chỉ chạm, nhấn chuột, phím, nhập liệu, cuộn do người dùng và quét mã thành công khi màn hình đang dùng mới tính. Không tính rê chuột, mở tab, F5, focus, tải nền, refresh token hoặc đồng hồ chạy. Không gửi nội dung phím hay mã hàng để ghi nhận hoạt động. |
| D3 | API kiểm tra hạn cho cả hai vai trò, kể cả khi refresh. Đồng hồ máy chủ quyết định quyền truy cập. Khóa giao diện cục bộ cả khi mất mạng. Các tab cùng phiên chia sẻ hoạt động và khóa cùng nhau. Hai lần đăng nhập độc lập có hạn riêng. |
| D4 | Khi hết hạn, xóa phiên cục bộ và cache riêng, giữ danh sách đổi ca. Dùng lại màn hình đăng nhập, chủ nhập mật khẩu, nhân viên dùng PIN. Không cho mở bằng một chạm. Đúng người quay lại đường dẫn còn quyền, người khác vào Bán hàng. |
| D5 | Giữ giỏ theo người trên máy, gồm saleId để chống bán trùng. Người đổi ca không thấy giỏ trước. Giỏ cũ chưa xác định người lập cần được xử lý trước khi triển khai, không tự gán cho người đăng nhập tiếp theo. Giữ chứng từ nháp đã lưu trên máy chủ. Bỏ sửa đổi biểu mẫu chưa lưu khi khóa, cảnh báo trước 30 giây. Không tự gửi lại thao tác ghi. |
| D6 | Phiên mới nhận ngưỡng hiện tại. Với phiên đang hoạt động, áp dụng thay đổi ở lần xác minh tiếp theo, tính từ hoạt động cũ. Trước khi nhận ngưỡng mới phải kiểm tra cả hạn cũ để tránh hồi sinh phiên. Phiên đã hết hạn luôn phải đăng nhập lại. Máy ngoại tuyến giữ hạn đã biết, không bảo đảm nhận thay đổi tức thì. |

## 2. Hợp đồng dự kiến

- GET và PUT `/api/stores/settings` dành cho chủ tiệm thêm `idleLockMinutes`. Nếu client cũ bỏ trường khi PUT, giữ giá trị đã lưu. Có trường thì bắt buộc số nguyên trong khoảng D1. Giữ nguyên kiểm tra version, audit và khả năng lưu nguyên tử. GET công khai và payment không trả trường này.
- Đăng nhập, đăng nhập PIN và refresh trả thêm ngưỡng hiệu lực, giờ UTC máy chủ và hạn không hoạt động UTC. GET `/api/auth/session` đọc trạng thái mà không gia hạn. POST `/api/auth/activity` có xác thực, không nhận thời điểm do máy khách cung cấp, trả cùng thông tin thời gian. Chỉ gửi khi có thao tác D2, gộp sự kiện dồn dập, gửi nốt thao tác cuối và không kéo dài phiên bằng bộ hẹn giờ độc lập. Không chặn thao tác bán để chờ phản hồi ghi nhận.
- Mốc khởi đầu là lúc đăng nhập thành công. Chỉ lần ghi nhận hợp lệ phía máy chủ mới dời hạn phía máy chủ. Không tự tăng hạn đã xác nhận khi mất mạng. Dùng thời lượng còn lại để hiển thị và kiểm tra lại trước khi hiện dữ liệu sau ngủ máy, tải lại hoặc quay về tab. Chặn thao tác đầu tiên nếu đã đến hạn.
- Phiên hết hạn trả 401 cho tài nguyên riêng, activity và refresh. Phân biệt hết hạn không hoạt động với JWT hết hạn thông thường để tránh vòng lặp refresh. Quyền sai ở phiên còn sống trả 403. Giữ nguyên quy tắc thu hồi khi khóa nhân viên, đặt lại PIN và phát hiện tái dùng refresh theo ADR-0011.
- Dự kiến V007 lưu mốc hoạt động và hạn đã xác nhận theo phiên ở SQL. Xoay token kế thừa mốc và hạn. Phiên cũ không có mốc phải đăng nhập lại một lần. Chỉ thử trên CSDL tạm từ V001–V006 sau duyệt. Không sửa migration đã phát hành. Chốt schema và cách xử lý dữ liệu cũ trong ADR trước triển khai.

## 3. Dữ liệu và kết quả tính độc lập

Mỗi ca có fixture riêng hoặc khôi phục trạng thái ban đầu. Dùng đồng hồ kiểm thử ở môi trường test, tách thời gian JWT và thời gian không hoạt động để kiểm đúng nguyên nhân 401. Không thêm endpoint chỉnh giờ vào sản phẩm.

| ID | Dữ liệu và mốc mong đợi |
|---|---|
| F1 | O là chủ, S và T là hai nhân viên. S đăng nhập lúc 08:00:00 giờ Việt Nam ngày 21/12/2026, tức 01:00:00 UTC. Hai tab A/B cùng phiên, máy C đăng nhập S riêng lúc 08:05. Với 15 phút, A/B cảnh báo 08:14:30, khóa 08:15:00. C khóa 08:20:00. |
| F2 | Như F1, máy chủ nhận thao tác cuối A lúc 08:12:00. Hạn A/B là 08:27:00, cảnh báo 08:26:30. C giữ nguyên. Refresh lúc 08:18 không đổi hạn A/B. |
| F3 | Ngưỡng 1 phút, quầy S có giỏ 2 × 12.000đ + 13.000đ = 37.000đ với saleId cố định. Một hóa đơn chờ chuyển khoản khác, một nháp nhập đã lưu, một biểu mẫu chưa lưu. Ghi lại tồn, sổ kho, số hóa đơn trước ca. |
| F4 | S không hoạt động từ 08:00. O giảm 15 xuống 5 lúc 08:07, S bị từ chối ở lần kiểm tra 08:08. Ca riêng tăng 15 lên 30 lúc 08:10, S kiểm tra 08:11 thì hạn là 08:30. Nếu kiểm tra lần đầu lúc 08:16 phải nhận 401 do đã qua hạn cũ. |

## 4. Kiểm thử API và SQL

| ID | Thao tác | Kết quả bắt buộc |
|---|---|---|
| A01 | Khách, S và O đọc, ghi cấu hình. Kiểm tra API công khai và payment. | Settings lần lượt 401, 403, 200 với đầu vào đúng. Hai API còn lại không lộ ngưỡng hay hạn. |
| A02 | Thử 1, 15, 480 rồi 0, −1, 481, 1.5, chuỗi, null và bỏ trường. Gửi kèm tên mới. | Ba giá trị đầu lưu đúng. Dữ liệu sai trả 400, tên và version không đổi. Bỏ trường giữ ngưỡng. Hai O ghi cùng version chỉ một 200, còn lại 409. |
| A03 | Cả hai vai trò, F1 đọc session lúc 08:14:59.999, đúng hạn và sau hạn. | 200 rồi 401 và 401. GET trước hạn không dời mốc. Kiểm tra riêng activity và refresh đúng hạn đều 401. C vẫn 200. |
| A04 | F2 xoay refresh, đọc báo cáo định kỳ, gọi API nghiệp vụ và đọc session. | Hạn vẫn 08:27. Token mới hợp lệ trước hạn và bị từ chối đúng hạn. Không tạo phiên mới khi refresh bị từ chối. |
| A05 | Gửi activity không xác thực, gửi thời gian tương lai, hai activity gần nhau và activity trễ sau khóa. | Khách 401. Không dùng giờ do client cung cấp. Mốc không lùi, không vượt giờ máy chủ, phiên đã khóa không được mở lại. |
| A06 | F4 giảm và tăng ngưỡng. Kiểm tra bằng GET, POST activity và refresh trên các phiên độc lập. | Đúng các hạn F4 trước khi xét gia hạn mới. Cập nhật cấu hình không tự ghi hoạt động cho S. |
| A07 | Đua refresh với khóa nhân viên, đặt lại PIN hoặc hết hạn. Đăng nhập lại cùng người. | Không sử dụng được phiên cũ sau thu hồi. Phiên mới không bị phản hồi cũ thay thế. Không ảnh hưởng máy độc lập khi chỉ một phiên hết hạn nhàn rỗi. |
| A08 | F3 yêu cầu ghi sau hạn, hoặc đã được xác thực trước hạn rồi mới hoàn tất. | Sau hạn trả 401, không thay đổi SQL. Yêu cầu đã qua xác thực có thể hoàn tất một lần. Đọc lại SQL theo saleId, số hóa đơn, trạng thái thanh toán và tồn khớp duy nhất kết quả thực tế. |
| A09 | Nâng DB thử từ V006 có phiên cũ, đăng nhập mới, khởi động lại API. | Phiên cũ yêu cầu xác thực lại, ngưỡng có sẵn được giữ. Phiên mới không được cộng thời gian vì khởi động lại. Chứng từ không đổi. |

## 5. Wireframe và kiểm thử giao diện

```text
Cửa hàng / Bảo mật                    Cảnh báo khi còn 30 giây
Tự khóa sau [ 15 ] phút               Sắp khóa màn hình · 00:30
Áp dụng cho mọi người ở cửa hàng.     Thay đổi chưa lưu sẽ bị mất.
[Hủy thay đổi] [Lưu thay đổi]         [Khóa ngay] [Tiếp tục làm việc]

Đã khóa do không hoạt động
[Người đã dùng máy]  [Đăng nhập tài khoản khác]
[PIN hoặc mật khẩu]  [Đăng nhập]
```

| ID | Tình huống | Kết quả bắt buộc |
|---|---|---|
| U01 | O mở cấu hình khi tải chậm, lỗi, nhập trống, nhập sai rồi hủy. S nhập URL trực tiếp. | Không lưu mặc định khi chưa tải. Có thử lại, lỗi gắn nhãn và đơn vị phút. Hủy trả giá trị cũ. S không thấy form và không gọi settings. |
| U02 | Dùng đồng hồ giả F1, thử riêng từng thao tác D2. Phát liên tục sự kiện nền. | Chỉ hoạt động hợp lệ mới gửi ghi nhận. Không đếm hai lần một lần chạm. API tải nền không giữ màn hình mở. |
| U03 | Cảnh báo, bấm Tiếp tục lúc còn 1 giây, đúng hạn, lỗi mạng và Khóa ngay. | Chỉ tiếp tục khi máy chủ chấp nhận trước hạn. Khóa ngay dọn phiên và yêu cầu đăng xuất khi có mạng. Không cho Escape, thao tác bên dưới hay phản hồi trễ bỏ qua khóa. |
| U04 | F5, Back, tab nền, ngủ máy quá hạn, tải trạng thái chậm hoặc lỗi. | Che nội dung trước khi xác minh. Không lóe dữ liệu báo cáo, QR, giỏ hoặc biểu mẫu. Không dùng được nút ghi, camera dừng. Hết hạn cục bộ vẫn khóa ngoại tuyến. |
| U05 | A/B dùng chung phiên, C riêng. Đổi ca ở A trong khi B đang refresh, sau đó B nhận kết quả cũ. | A/B cùng hạn, cùng khóa. B không tự mở bằng danh tính mới, không làm mất phiên mới. C không bị đăng xuất vì A/B nhàn rỗi. Không xoay trùng cùng refresh token. |
| U06 | F3 nhập sai PIN, đổi sang T, rồi S đăng nhập đúng. Thử trường hợp chưa có người dùng đã nhớ. | Sai PIN vẫn khóa. T vào Bán hàng, không thấy giỏ hoặc cache của S. S lấy lại đúng 37.000đ và saleId, nháp đã lưu còn nguyên. Không tự xác nhận hóa đơn. Danh sách rỗng vẫn đăng nhập được. |
| U07 | 320, 390, 768, 1024, 1440 px, zoom 200%, bàn phím ảo, Tab, Shift+Tab và trình đọc màn hình. | Không tràn ngang, nút chính cao ít nhất 48 px, focus trong cảnh báo, trả đúng vị trí khi tiếp tục. Thông báo đọc được mà không phát âm mỗi giây. Không dựa riêng vào màu. |

## 6. Playwright và cổng nghiệm thu

| ID | Luồng trên trình duyệt với API và SQL tạm |
|---|---|
| E01 | O lưu 1 phút, tải lại. S đăng nhập, để yên qua cảnh báo và khóa dù có tải nền. Đối chiếu 401 và trang đăng nhập. |
| E02 | F2 dùng hai tab và một browser context độc lập, thao tác ở A rồi kiểm tra B và C. Đối chiếu API khi mỗi phiên hết hạn. |
| E03 | F3 khóa lúc có giỏ, sai PIN, đổi ca, quay lại, đối chiếu số tiền, saleId và SQL theo U06. |
| E04 | Đưa tab về nền, mất mạng qua hạn, phục hồi, Back và F5. Không thấy dữ liệu cũ, không ghi lại chứng từ. |
| E05 | O giảm ngưỡng khi S đang làm việc, xác minh F4. Khóa nhân viên trong lúc hiện cảnh báo, thử tiếp tục và đăng nhập lại. |
| E06 | Lặp U07 trên năm chiều rộng, kiểm tra cảnh báo, khóa và nhập lại bằng bàn phím. Thử riêng thiết bị thật và trình đọc màn hình. |

Sau duyệt, khóa commit kế hoạch. Thêm xUnit trong `backend/FoMart.Tests`, Vitest và `frontend/tests/idle-lock.e2e.spec.ts` trước mã tính năng. Đồng bộ thời gian trình duyệt và API trong fixture, có ít nhất một lần chờ thật 60 giây với timeout riêng. Không dùng riêng đồng hồ Playwright để kết luận máy chủ đã hết hạn.

Ghi RED, GREEN và hồi quy đăng nhập, đổi ca, refresh, thu hồi, giỏ, thanh toán, cấu hình và tải nền theo ID. Đọc số ca từ JUnit. Kiểm tra network và console bằng Chrome DevTools, nghiệm thu trực quan bằng Computer Use. Không thu token, PIN, mật khẩu hoặc tài khoản nhận tiền vào báo cáo. Ghi Not run cho phần chưa thực hiện.
