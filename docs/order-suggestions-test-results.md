# Gợi ý đặt hàng · Kết quả kiểm thử

## 23/12/2026 · NFR-12 khi danh mục tăng nhanh

- Trước khi sửa, chạy riêng trên SQL Server tạm đạt 4.164 ms. Khi đã đọc gợi ý với danh mục nhỏ rồi thêm 5.000 sản phẩm và 14.000 hóa đơn, hai yêu cầu hết hạn SQL sau khoảng 30 giây và trả HTTP 500. Tại thời điểm đo, hai truy vấn chậm đều có trên 500.000 lần đọc logic và không bị phiên khác chặn.
- RED tại e1fd566. Kiểm thử đọc trước 8 sản phẩm dưới ngưỡng, nạp dữ liệu lớn rồi đọc đồng thời năm trang. Chạy riêng đã tái hiện lỗi. Giới hạn 15 giây lấy từ frontend/src/api/client.ts, tính từ lúc gửi nhóm yêu cầu sau khi nạp xong dữ liệu.
- GREEN tại 5e6172b. Chỉ truy vấn gợi ý dùng `OPTION (RECOMPILE)` để SQL Server lập kế hoạch cho từng lần đọc. Năm trang trả HTTP 200 trong 2.888 ms, mỗi trang 25 dòng, 125 ID khác nhau và cùng tổng 5.000. Giữ nguyên timeout và schema.
- Đánh đổi là chi phí biên dịch mỗi lần đọc. Đây là số đo trên máy phát triển với một tài khoản chủ, chưa đo tải kéo dài trên năm tài khoản độc lập.

## 12/12/2026 · Triển khai 69e9aab

| Phạm vi | Kết quả | Cách đối chiếu |
|---|---|---|
| A01–A28 và đối chứng | 38/38 qua | xUnit, SQL Server tạm, JWT, đồng hồ cố định. Báo cáo order-suggestions-green.trx. |
| U01–U12 và phần component của U14 | 25/25 qua | Vitest, route thật, HTTP giả lập. Toàn frontend 157/157, build và lint qua. |
| U15–U16, phần API | Qua | Bán 6 lon A làm tồn 3 → −3, gợi ý 3 → 4 lốc. Hủy đưa về 3 lon và 3 lốc. Nhập trực tiếp 7 lon đưa tồn lên 10, A biến mất, còn 7 dòng và 5 gợi ý. Không tạo phiếu đặt, sổ kho khớp. |

Backend chạy hai lượt riêng, 302/302 hồi quy (gồm 38 ca trên) và 2/2 bổ sung (luồng API, quy mô). Xem order-suggestions-regression.trx, order-suggestions-flow2.trx, order-suggestions-bench.trx và os-final.json tại backend/FoMart.Tests/TestResults. Các file này chỉ lưu cục bộ. Hai file cấu hình package backend và package-lock.json có thay đổi cục bộ trước khi triển khai, không thuộc PR.

**Đo quy mô NFR-12** với 5.000 sản phẩm dưới ngưỡng, thêm 1.000 hóa đơn/ngày trong 14 ngày, mỗi hóa đơn một dòng. Năm yêu cầu đồng thời dùng chung quyền owner, 5 trang trả 125 ID khác nhau và cùng tổng 5.000. Thời gian hoàn tất cả nhóm là 22.936 ms khi chạy kèm các bộ khác, 3.649 ms khi chạy riêng. Mốc đầu vượt thời gian chờ 15 giây của frontend. Đây là phép đo qua test host trong máy phát triển, chưa mô phỏng 5 tài khoản độc lập hoặc tải kéo dài. Lần dựng dữ liệu đầu hết hạn SQL trước khi đo. Đã dùng mã NF riêng cho hóa đơn test thay vì cấp liên tiếp 14.000 mã thật qua sequence NO CACHE, không sửa sequence hoặc giảm số dòng.

Giữ nguyên expected đã duyệt. Lượt frontend đầu 154/154 qua nhưng TypeScript báo khả năng undefined ở phần nguyên và phần tử đầu nhóm. Đã sửa cả hai. Review độc lập phát hiện thiếu cảnh báo truy vấn tạm dừng khi mất mạng, mất focus khi đổi trang và biểu tượng trùng Kiểm kê. Ba test bổ sung tại 265f0a0 tái hiện lỗi trước sửa (U04, U12 và U14). Đã kiểm lại mã nguồn sau sửa. Dùng TruckIcon riêng, giữ 4 tab điện thoại, dùng font và token hiện có.

**Chưa nghiệm thu trình duyệt.** Công cụ trình duyệt và helper Windows không khởi động được (os error 3), kể cả sau khi đặt lại phiên. Chưa kiểm trực quan U13 ở 320/390/768/1024/1440 px, zoom 200%, bàn phím và trình đọc màn hình thật U14, hoặc thao tác làm mới UI cùng database U15–U16. Các ca component không chứng minh hiển thị thực, đăng nhập thật, reload hay thiết bị thật. Chưa đánh dấu hoàn tất SC-09.

Chạy lại từ gốc repo với Docker Desktop, dùng database test riêng. Kiểm tra giao diện ở `/dat-hang/goi-y` bằng tài khoản chủ tiệm. Nhân viên phải nhận 403 khi gọi `GET /api/purchase-orders/suggestions?page=1`.

```powershell
dotnet test backend/FoMart.Tests --filter "Category!=Manual"
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run lint
```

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
