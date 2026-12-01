# Bằng chứng test lãi gộp

01/12/2026. Kế hoạch khóa `0c984d6`, contract `docs/gross-profit-contract.md`. Đây là kết quả thực thi, tách khỏi expected đã duyệt.

## Red trước implementation

- `dotnet test backend/FoMart.Tests --no-restore --filter 'Category!=Browser' --logger 'trx;LogFileName=gross-profit-red.trx' --results-directory TestResults/red`: discover 34 tests, 1 pass (fallback anonymous 401), 33 fail. Tất cả lỗi sau khi sửa fixture là actual 404 khi gọi endpoint lãi gộp chưa có; không có lỗi SQL/khởi tạo trong lần red cuối. Kết quả TRX ở `TestResults/red/gross-profit-red.trx`, log `TestResults/backend-red.log` (artifact, không commit).
- `npm.cmd run test -- --reporter=verbose`: 12 component tests được discover và fail tại assertion module GrossProfitPage chưa tồn tại. Log `TestResults/component-red.log`. Chạy trong Node/jsdom, không trình duyệt. Không thay expected để xanh.
- Trước lần red hợp lệ đã sửa lỗi hạ tầng fixture: SET QUOTED_IDENTIFIER phải là batch riêng để CREATE TRIGGER đứng đầu batch; fixture cancelled phải điền metadata theo CHECK; xác nhận lại hóa đơn paid trả 409 theo API đang có, test vẫn yêu cầu không cộng trùng tiền. Không tính các lần khởi tạo lỗi là red nghiệp vụ.

## Giới hạn trình duyệt

Playwright đã có test source cho hành vi, viewport và E2E, nhưng chưa thực thi hợp lệ. Lần thử đầu thiếu browser binary; lệnh chạy lại Chrome headless bị automatic approval review từ chối vì workspace yêu cầu CUA cho browser automation. Không chạy qua runner/CI gián tiếp để tránh lách từ chối. UI-18/19/20, screenshot và E2E thật qua trình duyệt hiện Not run. Component tests không thay các kiểm tra này.

Không bổ sung test module cũ trong bước này. Hồi quy liên quan Revenue và stock ledger nằm trong test lãi gộp. Sẽ ghi green và giới hạn thực tế sau implementation.
