-- NFR-09. Phiên cũ thiếu mốc phải đăng nhập lại. Không sửa ngưỡng đã cấu hình.
SET XACT_ABORT ON;
ALTER TABLE auth.refresh_tokens ADD
    last_activity_at DATETIME2(7) NULL,
    idle_expires_at DATETIME2(7) NULL;
