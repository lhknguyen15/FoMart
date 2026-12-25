# ADR 0016 · Nhận chuyển khoản SePay

25/12/2026 · Đã duyệt [D1–D7](../sepay-test-plan.md) tại adc6e0b. Thay các lựa chọn khác biệt ở ADR-0004. Dùng HMAC trên thân gốc, không dùng API Key hoặc tra UUID từ ID số. Chỉ chủ được gán, ghi lý do. Không lưu nội dung ngân hàng nguyên bản. Ánh xạ đầu tiên là Vietcombank 970436. HTTPS bắt buộc ngoài kiểm thử loopback riêng. Bí mật SePay__WebhookSecret đặt ở máy chủ.

V009 thêm thời điểm bật, mốc seq và trạng thái vào core.stores, bảng sales.payment_transactions khóa chính ID SePay, dấu so trùng, số tiền, thời gian, mã trích, sale_id, trạng thái, nguồn, người gán, lý do và rowversion. Cấm hai khoản chốt cho cùng hóa đơn. Với tiệm chưa từng bật, giữ hành vi đổi VietQR của SC-15. Kể từ lần bật đầu, không đổi tài khoản khi còn hóa đơn chờ. Dùng khóa hàng trên cấu hình khi nhận, khóa hóa đơn như xác nhận tay và điểm lưu trước trừ hàng để hoàn tác riêng phần kho khi gặp BR-05.

POST /api/payments/sepay/webhook nhận JSON đã ký theo kế hoạch. GET /api/payments?page=1&status=... và POST /api/payments/{id}/assign (code, reason, version) chỉ chủ. GET /api/payments/updates trả thông tin tối thiểu về khoản liên quan hóa đơn cho quầy. GET/PUT /api/stores/settings có sePayEnabled, GET có sePayReady. Cờ sales làm mới dữ liệu sau commit. Không sử dụng tài khoản thật trong kiểm thử.
