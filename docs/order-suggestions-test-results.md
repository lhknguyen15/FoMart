# Gợi ý đặt hàng · Kết quả kiểm thử

## 12/12/2026 · RED trước triển khai

Kế hoạch [8438dcf](order-suggestions-test-plan.md) đã merge qua #36. Nhánh `feature/order-suggestions` từ `84267e0`. Commit test `5772d48`, sau đó `7c66fd8` cô lập A07 theo ID để tránh bật lại ngưỡng của sản phẩm cũ trùng tên và bổ sung kiểm tra kiểu dữ liệu A25. Giữ nguyên expected.

| Bộ test | Qua | Thất bại | Bằng chứng |
|---|---:|---:|---|
| xUnit, A01–A28 và đối chứng, 7c66fd8 | 3 | 35 | 34 HTTP 404 thay vì 28 × 200, 5 × 400 và 1 × 403. A25 chưa có phương thức tính trong Domain. |
| Vitest, 5772d48 | 3 | 19 | 17 ca chưa tìm thấy route /dat-hang/goi-y, 2 ca thiếu liên kết ở menu và Tồn kho. ESLint file test qua. |

Số lượt chạy gồm các biến thể tham số và kiểm tra đối chứng. 44 mục của kế hoạch gồm cả kiểm thử trình duyệt. Không suy ra đã kiểm đủ 44 mục từ số lượt chạy.

- SQL Server Testcontainers riêng. Ca đối chứng kiểm tồn A = 3, lượng bán A = 32, ledger-check rỗng và gọi báo cáo hiện có. Hai ca 401 qua do lớp xác thực chung. Chưa chứng minh phân quyền của endpoint mới.
- Frontend qua kiểm tra bốn tab, ẩn liên kết với staff và giữ deep link qua RequireAuth bằng route mô phỏng. Chưa xác nhận đăng nhập thật. U04–U12 và U14 còn các assertion phía sau bước tìm route. A25 kiểm kiểu trả về dự kiến qua reflection và chuỗi JSON mẫu, chưa kiểm DTO thật.
- Chưa chạy U13, bàn phím và trình đọc màn hình thật của U14, U15–U16 qua trình duyệt, đo NFR-12, GREEN và hồi quy. Chưa thay đổi mã sản phẩm hay database người dùng.

Chạy từ thư mục gốc với Docker Desktop đang hoạt động và dependencies đã cài. Các lệnh test ở mốc RED dự kiến trả mã khác 0. Báo cáo cục bộ trong backend/FoMart.Tests/TestResults, không commit.

```powershell
dotnet test backend/FoMart.Tests --filter FullyQualifiedName~OrderSuggestionsTests --logger 'trx;LogFileName=order-suggestions-final-red.trx'
npm.cmd --prefix frontend test -- tests/order-suggestions.component.test.tsx --reporter=json --outputFile=../backend/FoMart.Tests/TestResults/order-suggestions-red.json
```
