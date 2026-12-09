# Tỷ lệ ghi nhận — bằng chứng thực thi

Ngày 09/12/2026. Người dùng duyệt “Duyệt”; khóa RR-D1…D5, fixture, expected, API contract và wireframe ở `e5c24d7` ([PR #34](https://github.com/lhknguyen15/FoMart/pull/34)). Nhánh `feature/report-recording-rate` chứa cả kế hoạch nếu PR #34 chưa merge; không tự merge remote.

Test trước code: commit `37b1008` thêm HTTP tests và component tests. Chạy red ban đầu phát hiện lỗi fixture (created_by thiếu, CHECK reason/zero move, phiếu cũ chưa đóng và base unit thiếu ở case trước); sửa setup trước implementation, không đổi oracle. Frontend red 23 fail/2 pass: thiếu trang và owner navigation; staff navigation và bốn task tabs có sẵn nên pass. Không coi lỗi setup là red tính năng.

Đang thực thi. API/component xanh, build/lint, hồi quy, UI/CUA/E2E và review độc lập chưa được kết luận. Không migration mới, không chạy test trên database người dùng. Thay đổi `frontend/package-lock.json` cục bộ giữ ngoài commit.
