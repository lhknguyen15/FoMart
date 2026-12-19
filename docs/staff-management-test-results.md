# UC-11 · Kết quả kiểm thử quản lý nhân viên

20/12/2026 · [Plan 8aa9340](staff-management-test-plan.md) · [ADR-0011](adr/0011-staff-sessions.md)

## Các mốc

- Test trước mã tính năng tại `ad21a43`. Trên nền `f73ce85`, 7 bài xUnit UC-11 thất bại, 5 bài component thất bại. Playwright chạy 30 ca, 21 ca cũ đạt và 9 ca mới thất bại vì đường dẫn trả trang không tìm thấy.
- Trên nền cũ, tạo hợp lệ, đổi tên, phân quyền và một số kiểm tra khác đã qua trong các bài gộp. Ghi nhận lỗi tạo staff với PIN rỗng trả 201, thiếu version, không rollback khi thu hồi lỗi, refresh còn hoạt động sau đổi PIN và access token cũ đọc được hóa đơn sau khóa.
- Triển khai `2c4c554`. xUnit UC-11 đạt 7/7 trên SQL Server Testcontainers, gồm kiểm chứng người lập và 37.000đ sau đổi tên. Đã bổ sung chờ xác thực form bất đồng bộ trước thao tác kế tiếp trong U04, giữ nguyên kết quả mong đợi.
- Lượt Playwright đầu sau khi nối UI đạt 25/30. E05 phát hiện Escape không trả focus ở cả năm kích thước. Sau khi đóng dialog trước lúc gỡ khỏi DOM, Chrome headless đạt 30/30, không bỏ qua. Sau lượt này đã mở rộng E01 với đổi người trên cùng máy và E05 với vị trí liên kết trong viewport.
- Vitest mở rộng đạt 209/212 trước khi sửa điều hướng. Ba ca bảo vệ hợp đồng bốn tab tác vụ phát hiện tab mới. `b25ce5b` chuyển Nhân viên lên thanh đầu trang cho owner trên mobile, giữ menu bên trên desktop. Không thay đổi test hồi quy cũ.
- Sau khi giữ bốn tab, Vitest 212/212, build và lint đạt. Chrome DevTools kiểm tra lối vào ở 320 và 1024 px. Tab đi từ Họ tên sang Số điện thoại, Shift+Tab quay lại và Escape trả focus về nút mở. Console không có lỗi hoặc cảnh báo trong lượt kiểm tra này.
- Tại `f60dd2f`, E01 mở rộng đạt. E05 ở 1440 px phát hiện chỉ 98,958% liên kết nằm trong vùng nhìn thấy, cả local và CI đạt 29/30. Thêm khoảng đệm cuộn và giữ nguyên ngưỡng 99%. Đối chiếu bản cuối qua JUnit trong job browser tại commit mới nhất của PR.

## Phạm vi bằng chứng

| Ca | Bằng chứng |
|---|---|
| A01–A08 | StaffManagementTests kiểm tra quyền, trùng số, biên đầu vào, DTO, khóa và lịch sử. Dùng các số riêng và seed có sẵn. F0/F1 đúng số dòng được mô phỏng ở component, không ép tổng số dòng trong database dùng chung. |
| A09–A14 | Dùng hai phiên, xen kẽ refresh, ép lỗi SQL bằng trigger trong container, đọc lại qua kết nối khác. Test cạnh tranh kiểm tra kết quả quan sát được, không đảm bảo mọi thứ tự lập lịch từng xảy ra. |
| U01–U07 | Component và Playwright kiểm tra truy cập, tìm kiếm, tạo, lỗi, đóng form, PIN, khóa, mở khóa và xung đột. Chưa kiểm tra toàn bộ log hay tất cả trường hợp mất mạng thật. |
| U08, E01–E04 | Dùng tài khoản thử nghiệm, các browser context riêng, xác minh mã cửa hàng trước khi ghi. Có kiểm tra truy cập trực tiếp bằng staff. Chưa kiểm tra riêng nút Back với cache trình duyệt. |
| U09, U10, E05 | Kiểm tra mở form bằng Enter, Escape, focus và tràn ngang ở 320, 390, 768, 1024 và 1440 px. Chrome DevTools quan sát danh sách ở năm chiều rộng qua các lần chỉnh UI, xem form 320 px và kiểm tra console. Cần đánh giá lại toàn bộ bản cuối theo wireframe. |

**Not run** · Computer Use nghiệm thu bản cuối, zoom thật 200%, trình đọc màn hình, bàn phím ảo trên thiết bị thật và toàn bộ chuỗi Tab/Shift+Tab. Chưa kết luận nghiệm thu đầy đủ U09–U10. Không chạy migration hay seed trên FoMart kinh doanh.
