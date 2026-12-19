# ADR-0011 · Phiên đăng nhập và phiên bản tài khoản nhân viên

20/12/2026 · UC-11, SC-01 và SC-15. [Kế hoạch đã duyệt tại 8aa9340](../staff-management-test-plan.md), R1–R6.

## Quyết định

Dùng lại `auth.users.row_version` và `auth.refresh_tokens` từ V001. Không cần migration. Mỗi thiết bị đăng nhập có dòng refresh riêng. JWT mang claim `sid` là ID dòng đó. Mỗi yêu cầu có JWT staff hợp lệ phải khớp cả user ID, phiên còn hạn, chưa thu hồi và tài khoản đang hoạt động. Đổi tên không thu hồi phiên. Không đưa PIN, mã băm hay refresh token vào JWT.

Khi xoay refresh, lấy khóa cập nhật trên tài khoản rồi đọc lại token trong cùng giao dịch. Khi khóa tài khoản hoặc đặt lại PIN nhân viên, ghi user có kiểm tra rowversion và thu hồi tất cả refresh token trước khi commit. Nếu xoay trước, phiên vừa cấp bị thu hồi cùng các phiên khác. Nếu quản trị ghi trước, không thể dùng token cũ để tạo phiên mới. Mở khóa không hồi sinh token. Yêu cầu đã vượt qua kiểm tra trước khi giao dịch commit có thể hoàn tất.

## Hợp đồng và tương thích

- GET `/api/users?includeInactive=true` và các phản hồi ghi có `version` là chuỗi Base64. PUT `/api/users/{id}` gửi name, isActive, version. PUT `/api/users/{id}/pin` gửi pin, version. Dùng version từ lần đọc gần nhất và không giải mã tại UI.
- Với staff, thiếu hoặc sai phiên bản trả 409. Kể cả đăng nhập cũng có thể làm đổi phiên bản vì last_login_at thay đổi. Khi xung đột, tải lại và để chủ tiệm quyết định. Không tự gửi lại thao tác cũ.
- Khi đã khóa, chỉ cho mở lại với cùng tên. UI chỉ tạo và quản lý staff. API quản trị owner hiện có giữ hợp đồng cũ.
- Client quản lý cũ phải cập nhật trước khi ghi staff. JWT staff cũ thiếu sid nhận 401. Client có refresh hợp lệ có thể xoay lấy phiên mới. Phiên cũ sau xoay hay đăng xuất không còn dùng được cho staff. Nếu refresh bị từ chối, UI xóa phiên và cache, giữ danh sách đổi ca của máy.

## Đánh đổi

Mỗi yêu cầu staff có thêm truy vấn theo khóa chính. Kiểm tra role ở controller vẫn bắt buộc. Hai tab dùng cùng refresh token có thể kích hoạt chính sách phát hiện dùng lại token hiện có. Không đồng bộ trạng thái khi thiết bị ngoại tuyến. Không triển khai tự khóa theo thời gian chờ trong phạm vi này.
