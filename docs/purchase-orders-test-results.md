# Phiếu đặt hàng · Kết quả kiểm thử trước triển khai

12/12/2026 · Nhánh `feature/purchase-orders` từ `7222908`. [Kế hoạch 63c19d5](purchase-orders-test-plan.md) đã merge qua PR #38. Xem [ADR-0009](adr/0009-purchase-order-confirmation.md). Chưa có mã tính năng hoặc V006.

## Mốc RED

| Bộ kiểm thử | Đã chạy | Qua | Thất bại | Bằng chứng cục bộ |
|---|---:|---:|---:|---|
| xUnit, SQL Server Testcontainers, 851f02d | 78 | 5 | 73 | purchase-orders-final-red.trx |
| Vitest, jsdom, 8f92be4 | 40 | 0 | 40 | po-ui-strict-red.json |
| Playwright, 2368ce3 | 0 | — | — | Nhận diện 7 kịch bản bằng --list |

58 mục trong kế hoạch bao gồm nhiều biến thể, kiểm tra thủ công và đối chứng. Số lượt thực thi không tương đương số mục đã nghiệm thu. Báo cáo tự sinh nằm trong backend/FoMart.Tests/TestResults, không commit.

### Backend

- **70 ca API** dừng vì chưa có route phiếu đặt. Trong đó 4 trường hợp cần 404 nghiệp vụ nhận 404 rỗng, thiếu HTTPResponseData. Các yêu cầu đồng thời cũng nhận 404. Chưa kết luận về tính nguyên tử, chống trùng, quyền owner hoặc kết quả nghiệp vụ phía sau các bước này.
- **3 ca DB tách riêng** gồm A30 SQL không ném 50002 khi đổi hệ số của đơn vị chỉ có dòng đặt hàng, A32 thiếu file V006 và A33 chưa có hai bảng chốt. A30 chạy trong giao dịch có rollback. Không tính thiếu migration làm RED API.
- **5 ca qua** gồm dữ liệu F1 và gợi ý đối chứng, hai ca xác thực chung (không token và token hết hạn), Catalog chặn đổi hệ số ở A30 và A34 nhập trực tiếp độc lập. Không dùng kết quả xác thực chung để suy ra staff đã bị chặn ở endpoint mới.
- Mốc đầu 1037fb1 có lỗi fixture. A07 ở 100 và 101 dòng gặp JSON bị chia nhỏ khi đọc ExecuteScalar. A34 làm tồn Mì gà của F1 đổi từ 50 lên 52. Commit 851f02d bọc FOR JSON trong một giá trị và dùng sản phẩm riêng cho phiếu nhập. Vẫn yêu cầu tồn 50, vẫn kiểm mốc 100/101 và giữ nguyên payload. Đã loại lượt đầu khỏi số liệu trên.

### Frontend

- U01–U20 có test thành phần trên router của ứng dụng, HTTP giả lập. 14 ca chưa có route, 24 ca thiếu ô chọn hàng và 2 ca thiếu liên kết Phiếu đặt hoặc Lập thủ công. Chưa đi tới các bước sau như thử lại, tải lại, đổi tài khoản, lưu tạm và clipboard. Các ca này phải được chạy lại sau triển khai.
- c737614 tạo bộ component. 2368ce3 thêm thử lại sau 401, xóa dữ liệu chưa xác nhận khi đổi tài khoản, lỗi storage, host thử riêng và kịch bản browser. 8f92be4 kiểm tra sự tồn tại của lần gọi trước khi lấy payload và xử lý đường dẫn an toàn với noUncheckedIndexedAccess.
- Build backend không lỗi hoặc cảnh báo. Kiểm tra kiểu TypeScript riêng cho hai file test và ESLint qua. Không suy ra giao diện đã chạy từ build hoặc lint.

## Chạy lại

Máy cần Docker Desktop, .NET 10 và dependencies frontend. Tại mốc RED, hai lệnh test sau dự kiến trả mã lỗi. Không dùng DB người dùng.

```powershell
dotnet test backend/FoMart.Tests --filter FullyQualifiedName~PurchaseOrderTests
npm.cmd --prefix frontend test -- tests/purchase-orders.component.test.tsx
npm.cmd --prefix frontend run test:browser -- --list purchase-orders.spec.ts
```

Khi nghiệm thu sau triển khai, host thủ công `ServePurchaseOrders` chỉ bật với FOMART_MANUAL_REVIEW=1. Host cấp DB tạm, ghi ApiUrl, Store và StopFile vào TestResults/purchase-order-host.json, không lưu token. Chỉ định FOMART_TEST_API_URL đúng bằng ApiUrl của host và FOMART_PO_REVIEW=1 cho phiên kiểm tra browser riêng. Mã E2E đối chiếu tên cửa hàng ngẫu nhiên qua proxy trước đăng nhập và thao tác ghi. Tạo file trống tại StopFile của phiên để dừng hoặc chờ tối đa 30 phút. Host này không phải test nghiệm thu.

## Chưa chạy hoặc chưa kiểm chứng

- A24 đọc khi chưa commit, A31 các thứ tự tranh chấp ngoài ca cập nhật danh mục trước, A32 nâng cấp DB V005 có dữ liệu và chạy lại migrator, A33 thử ghi thực với role ứng dụng. Test quyền hiện kiểm tra quyền hiệu lực, còn phải thử INSERT hợp lệ và UPDATE/DELETE bị từ chối sau khi có schema.
- U04–U20 cần bổ sung kiểm tra trực quan và tương tác thật, gồm đổi NCC rồi hủy, 100/101 dòng trên UI, rời nháp, lọc và tải lại, bàn phím, xử lý chậm. U21–U24 chưa chạy trên browser, thiết bị thật, zoom 200%, trình đọc màn hình hay clipboard thật. Kịch bản U24 hoàn tất phiếu nhập qua API. Chưa nghiệm thu nhập trực tiếp bằng UI.
- Chưa chạy GREEN, hồi quy đầy đủ hoặc CI cho nhánh này. Không chạy migration trên FoMart thật.
