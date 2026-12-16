# Quy trình phát triển FoMart

## Bước 0 – Chuẩn bị (2–3 ngày)

1. Tạo repo GitHub theo cấu trúc trong `CLAUDE.md`.
2. ~~`docker-compose.yml` chạy SQL Server~~ (đã có): `docker compose up -d` rồi `./database/migrate.ps1 -Docker -Seed`. Mật khẩu SA trong `.env` (mẫu `.env.example`), cổng 14330.
3. GitHub Project: mỗi giai đoạn là một milestone, mỗi việc nhỏ là một issue, ghi rõ UC/BR liên quan (ví dụ "UC-01, BR-09, BR-20").
4. CI GitHub Actions chạy build, lint, test backend, component và [Playwright](browser-testing.md) mỗi lần push hoặc mở/cập nhật PR.

## Vòng lặp cho mỗi tính năng

1. Đọc lại use case và quy tắc liên quan trong `docs/spec.md` và sơ đồ trong `docs/module-workflows.md`.
2. Trước implementation: viết tiêu chí chấp nhận, test case, fixture và expected tính độc lập từ nghiệp vụ; ghi điểm chưa chốt. Với frontend, thêm luồng thao tác, wireframe và case loading/rỗng/lỗi/quyền/responsive/accessibility/E2E.
3. **Trình người dùng duyệt bộ kiểm thử và quyết định nghiệp vụ trước khi implement.** Chưa có duyệt thì chỉ làm phân tích/tài liệu, không triển khai tính năng. Quy ước do người dùng yêu cầu ngày 01/12/2026; ví dụ: [kế hoạch lãi gộp](gross-profit-test-plan.md).
4. Khóa phiên bản đã duyệt; chốt contract API và schema. Viết test tự động trong repo trước code tính năng, commit riêng và chạy red có bằng chứng: lỗi do hành vi còn thiếu, không do hạ tầng hoặc test không được discover. Khai báo thư mục test trong CLAUDE.md trước khi tạo.
5. Implement để đạt test đã khóa: domain thuần → repository/service/controller, migration mới nếu cần, rồi frontend. Không đổi expected để hợp thức hóa code; thay yêu cầu/test phải trình lý do và được người dùng duyệt lại trước khi tiếp tục phần phụ thuộc.
6. Chạy green và hồi quy, lưu bằng chứng gắn commit. Frontend cần component/E2E với môi trường kiểm thử riêng và nghiệm thu trực quan theo wireframe đã duyệt trên các kích thước đã chốt; thử điện thoại thật khi có. Build/lint hoặc review source không thay thế kiểm thử UI. Case chưa kiểm chứng ghi Not run.
   - Lưu case E2E đã duyệt trong `frontend/tests/*.e2e.spec.ts` trước khi viết code tính năng. Chạy `npm run test:e2e` trong frontend và đối chiếu từng ID với JUnit.
   - Dùng Chrome DevTools MCP để điều tra lỗi console, network, CSS hoặc hiệu năng trên fixture riêng. Dùng Computer Use để đánh giá bố cục và thao tác. Ghi bằng chứng riêng cho từng bước đã thực hiện.
7. PR ghi trace yêu cầu → test → kết quả và giới hạn. Người dùng tự review/merge; không lấy tự review code sau implement làm căn cứ nghiệm thu duy nhất. Nhánh feature → develop; cuối giai đoạn develop → main và tag theo Git flow trong CLAUDE.md.
8. Cập nhật spec/ADR sau khi quyết định được duyệt; giữ lịch sử test plan và kết quả, không viết lại kế hoạch cũ như thể đã có trước code.

## Lộ trình (spec mục 10)

1. Nền tảng (tuần 1–2)
2. Nhập và bán (tuần 3–5) – mốc "dùng thử được". Bắt đầu bằng trừ kho FEFO + sổ biến động, test kỹ trước khi làm màn hình bán hàng.
3. Giữ dữ liệu đúng (tuần 6–7): xuất hủy, hạn dùng, kiểm kê, hủy hóa đơn/phiếu nhập.
4. Báo cáo và đặt hàng (tuần 8–9)
5. Minimart (tuần 10–11): nhân viên, PIN, phân quyền, nhiều vị trí, chuyển kho, máy quét bàn phím, SignalR.
6. Hoàn thiện (tuần 12+): offline, PWA, xuất Excel, chạy thử ở tiệm thật.

## Giai đoạn 1 – thứ tự cụ thể

| # | Việc | Lý do |
|---|---|---|
| 1 | Thử quét mã bằng camera điện thoại (trang React đơn giản, HTTPS) | Rủi ro lớn nhất, cần biết sớm |
| 2 | Skeleton backend + frontend chạy được, gọi được nhau | Khung cho các phần sau |
| 3 | ~~Script database~~ (đã có ở `database/`) → scaffold DbContext + entity, Repository/UoW nền | Nền dữ liệu |
| 4 | Quy tắc sản phẩm/đơn vị trong `Domain/Rules` (BR-09, 10, 12, 20) | Quy tắc lõi |
| 5 | API danh mục, Swagger, seed dữ liệu mẫu | Có dữ liệu làm giao diện |
| 6 | Đăng nhập chủ tiệm bằng JWT | Bảo vệ API |
| 7 | Màn hình danh sách/chi tiết sản phẩm, khai báo mã vạch bằng camera | Hoàn thành UC-01 |
| 8 | Deploy lần đầu | Có link demo sớm |

## Kiểm thử bắt buộc

- Tổng `stock_moves` luôn bằng `stock`.
- Bán 1 thùng trừ đúng 24 lon (theo hệ số).
- FEFO trừ đúng lô hết hạn trước.
- Hai máy bán cùng lúc không sai tồn.
- Hóa đơn offline đồng bộ không bị trùng.

## Nguyên tắc giữ nhịp

- Mỗi issue xong trong 1–2 buổi; lớn hơn thì chia nhỏ.
- Cuối mỗi tuần có thứ chạy được để demo.
- Ghi lại khó khăn và cách giải ngay khi gặp (nguyên liệu cho README, ADR và phỏng vấn).
