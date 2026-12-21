# 0014 · Phiếu chuyển kho và tự bù khi thanh toán

21/12/2026 · Chấp nhận D1–D7 theo [kế hoạch UC-07](../stock-transfers-test-plan.md) tại f8f4db8.

## Bối cảnh

Khi kệ thiếu hàng, nhân viên cần biết lượng có thể lấy từ kho sau. Hai máy có thể cùng chuyển hoặc bán lô cuối. Một lần gửi lại do mất mạng cũng có thể ghi sổ hai lần.

## Quyết định

- Chủ và nhân viên được chuyển giữa hai vị trí khác nhau đang dùng. Mức tối thiểu chỉ chi phối gợi ý từ kho sau lên kệ. Máy chủ tính lại lượng chuyển được trong giao dịch. Thiếu một dòng thì từ chối cả phiếu.
- Quy đổi theo đơn vị cơ sở, khóa sản phẩm theo ID tăng dần, giữ khóa đọc vị trí và khóa cập nhật tồn lô. Dùng FEFO cho hàng theo hạn và FIFO cho hàng còn lại. Loại lô tạm và lô hết hạn trước hôm nay theo giờ Việt Nam. Lượng âm làm giảm khả dụng. Mỗi phần phân bổ sinh một cặp biến động cùng lô và giá vốn. Trigger sổ kho cập nhật tồn.
- V008 giữ request_id và request_body cho phiếu thủ công. Khóa ứng dụng theo UUID trước khi tra cứu. Chỉ cùng người và nội dung chuẩn hóa mới được nhận lại phiếu. Thứ tự dòng không ảnh hưởng. Chỉ mục duy nhất chặn ghi trùng. Trình duyệt lưu yêu cầu chưa rõ kết quả theo người trong sessionStorage của tab, người dùng chủ động gửi lại. Nếu mất tab, kiểm tra lịch sử trước khi lập phiếu mới.
- Khi thanh toán, gom nhu cầu theo sản phẩm và chỉ bù phần thiếu từ các kho sau theo thứ tự lô chung. Mỗi cặp hóa đơn và kho đi có tối đa một phiếu. Ghi biến động bù rồi đọc lại tồn để trừ bán trong cùng giao dịch. Lỗi khi bán sẽ hoàn tác cả bước bù. Vẫn áp dụng BR-01 và BR-05 nếu thiếu.
- Hủy bán trả hàng về đúng lô ở kệ. Phiếu chuyển vẫn có hiệu lực. Để đưa hàng về kho, lập phiếu ngược riêng.

## Triển khai

V008 sử dụng bảng có từ V001. Trước khi áp dụng, kiểm tra các cặp sale_id khác NULL và from_location_id bị trùng vì chúng làm tạo chỉ mục thất bại. Không sửa migration cũ. Triển khai schema trước khi chạy API mới. Khi quay về API cũ, giữ các cột và chỉ mục để bảo toàn lịch sử.
