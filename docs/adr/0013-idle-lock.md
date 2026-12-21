# ADR-0013 · Tự khóa theo phiên

21/12/2026 · [NFR-09](../spec.md) · [Kế hoạch khóa tại 6db4262](../idle-lock-test-plan.md)

## Dữ liệu và phát hành

V007 bổ sung hai cột UTC nullable `last_activity_at` và `idle_expires_at` cho `auth.refresh_tokens`. Phiên cũ không có mốc phải đăng nhập lại. Không sửa V001–V006. Áp dụng V007 trước API mới. Trước khi nâng cấp, rà ngưỡng ngoài 1–480 và xử lý giỏ bán dở ở các quầy. Không tự chuyển giỏ cũ cho người khác. Chỉ chạy migration trên SQL thử trong đợt này.

## Quyết định

- Cả hai vai trò phải có sid còn hiệu lực. API kiểm tra hạn đã lưu và hạn tính từ lần hoạt động cuối với ngưỡng hiện tại. Không được tăng hạn khi một trong hai đã qua. Thay đổi chỉ có hiệu lực ở lần kiểm tra tiếp theo. Đổi refresh giữ mốc hoạt động. Đồng bộ lần ghi bằng so sánh hai mốc và khóa khi xoay token.
- GET `/api/auth/session` xác minh mà không cộng hoạt động. POST `/api/auth/activity` dùng giờ máy chủ, không nhận nội dung phím hoặc mã hàng. Cả hai trả idleLockMinutes, serverNow và idleExpiresAt. 401 có X-FoMart-Session bằng invalid báo không thể dùng tiếp phiên. JWT hết hạn thông thường vẫn có thể xoay qua refresh hợp lệ.
- Chủ tiệm đặt idleLockMinutes tại GET và PUT `/api/stores/settings`. Nếu client cũ bỏ trường này, ngưỡng hiện tại được giữ. Cấm null, chuỗi và số ngoài 1–480. Mặc định 15.
- Trình duyệt tính thời lượng còn lại theo giờ máy chủ, gộp thao tác gần nhau và đồng bộ mốc giữa các tab. Khi có Web Locks, các tab dùng khóa chung để xoay token. Thiết bị thiếu Web Locks chỉ có cơ chế gộp trong một tab và đối chiếu phiên đã lưu. Còn rủi ro hai tab xoay đồng thời trên thiết bị đó.
- Giỏ mới giữ saleId riêng theo tài khoản. Giữ danh sách đổi ca. Khi khóa, bỏ phiên cục bộ, cache và biểu mẫu chưa lưu. Khóa ngay có gửi yêu cầu đăng xuất khi kết nối được. Mất mạng không thể xác nhận thu hồi trên máy chủ ngay. Không đồng bộ thay đổi cấu hình tức thì đến máy ngoại tuyến.
