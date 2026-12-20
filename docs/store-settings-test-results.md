# UC-11 · Kiểm thử cấu hình cửa hàng

Ngày 20/12/2026 · [Kế hoạch](store-settings-test-plan.md) tại `8840f50` · [ADR-0012](adr/0012-store-settings.md)

## Từ kiểm thử đến triển khai

Ở commit kiểm thử `233e646`, 6 ca xUnit, 6 ca Vitest và 10 ca Playwright chưa đạt. API quản trị và trang mới chưa tồn tại. Cờ tài khoản công khai chưa xử lý đủ trường hợp thiếu dữ liệu. Mở lại thanh toán có thể dùng mã cũ. Sau khi triển khai, thêm một ca U06 tái hiện lỗi biểu mẫu còn hiện sau PUT 403 rồi sửa và chạy lại.

| Bộ kiểm thử | Kết quả tại máy phát triển |
|---|---|
| StoreSettingsTests | 6/6 đạt với API và SQL Server riêng. Kiểm tra phân quyền, tài khoản thiếu, biên dữ liệu, cập nhật, tắt VietQR, ghi đồng thời, lỗi SQL, hạn dùng, gợi ý đặt, giá nhập, quyền báo cáo và trạng thái hóa đơn chờ. |
| store-settings.component.test.tsx | 7/7 đạt với fetch mô phỏng. Kiểm tra quyền, tải lại, lỗi nhập, hủy, xác nhận, 403, 409, 500 và ẩn QR cũ. |
| store-settings.spec.ts | 10/10 đạt với Playwright Chrome, API và SQL riêng. E01 tên sau đăng xuất, E02 giải mã QR bằng ZXing sau đổi tài khoản và kiểm tra tắt mã, E03 thay đổi hai ngưỡng, E04 đổi quyền xem phiếu nhập, E05 xung đột và E06 thao tác bàn phím tại 320, 390, 768, 1024, 1440 px. |

## Đối chiếu Chrome DevTools

Ở 320 px, hai GET stores và settings trả 200 sau lượt tải bị hủy, không có cảnh báo hoặc lỗi console khi mở trang. Dùng Tab đến Tồn kho thấy nhãn bị khuất. Bổ sung kiểm tra cả bốn liên kết trong E06 trước khi sửa. Playwright đo tỷ lệ hiển thị của Tồn kho chỉ đạt 14% tại 320 px và 97,65% tại 390 px. Giảm khoảng đệm ngang trên điện thoại và cỡ chữ dưới 375 px, giữ chiều cao vùng chạm.

## Giới hạn bằng chứng

Các nhóm trên chỉ xác nhận những bước có assertion. Chưa kiểm đủ từng biến thể trong A01–A14 và U01–U10, gồm mất dòng cấu hình, toàn bộ đối chiếu audit, cảnh báo nháp nhập, xuất hủy, mất mạng sau ghi và thao tác nhấn đúp. Chưa kiểm thủ công zoom 200%, bàn phím ảo trên thiết bị thật, trình đọc màn hình và duyệt trực quan bằng Computer Use. Chưa nghiệm thu đầy đủ. Không chuyển tiền thật, không thay đổi cơ sở dữ liệu kinh doanh.
