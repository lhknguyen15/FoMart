# Báo cáo Tổn thất — bằng chứng thực thi

**Xác nhận sau bàn giao09/12/2026:** PR #33 đã merge vào develop `3d0b3ceb865bbce00ce26c51fb497db562a06cd1`; CI push commit merge success. Người dùng sau đó yêu cầu áp dụng migration: V005 đã chạy thành công trên FoMart/localhost14330, V001…V004 có sẵn được bỏ qua, không seed/backfill. Đã xác minh checksum khớp repo, bảng/cột/PK/FK/3CHECK bật và trusted, role fomart_app được SELECT/INSERT và bị DENY UPDATE/DELETE; snapshot_rows=0 ngay sau migration. Không đồng nghĩa dữ liệu legacy đã có snapshot. Các đoạn “chưa merge/chưa áp database” dưới đây là trạng thái lịch sử lúc bàn giao; giới hạn UI/E2E Not run vẫn giữ.

Ngày 09/12/2026, Windows/Chrome, nhánh `feature/report-loss`. UC-10/SC-14, UC-08/09 và LS-D1…D5. Người dùng duyệt “Tiếp tục thực hiện”, khóa expected/contract/wireframe tại `078bba6`. PR kế hoạch [#32](https://github.com/lhknguyen15/FoMart/pull/32) đã xác minh merge `0509328b7abe6f35b877bfeeaf93335ff9f7845b`. Implementation `b975cc1`. Chưa merge triển khai, chưa phát hành main hoặc chạy V005 vào database người dùng.

## Test trước code

- `7e5cf67`: fixture/test API và component, ADR/khóa plan. `084b7d6`: menu và assertion thiếu schema rõ ràng. Hai commit trước implementation.
- Red hợp lệ: API **47 fail / 1 pass / 48 executions**, `backend/TestResults/loss-red-locked.log` và `.trx`. Thất bại do endpoint chưa có hoặc assertion schema thiếu; không dùng lỗi Docker/compile làm red.
- Red frontend **23 fail / 2 pass / 25 executions**, `loss-frontend-red-locked.log`; thiếu trang/menu owner, staff/4tab đã pass. Expected F1 viết độc lập, không gọi implementation để sinh expected.
- `3438840`: pin thời điểm fixture API vào trước T cố định, rollback/retry và quyền snapshot; không đổi expected. API chứng từ dùng giờ thật, report test cố định 12 giờ Việt Nam; hai approval phát sinh sau T bị loại đúng, nên sửa clock harness thay vì bỏ cutoff production.
- `0e096a3`: thêm cảnh báo không cộng counts ở nhóm lý do, red 1 fail (`loss-count-warning-red.log`) trước sửa UI.
- `4f376d1`, `350cefc`: hồi quy bổ sung từ review cho write path giá vốn 0/NULL, metadata mismatch, auth return, trạng thái và biên lịch, barrier approval thật. Các test bổ sung này chạy trên implementation đang có; không gọi chúng là red trước code.
- Lần đầu Docker chưa chạy (`loss-infrastructure.log`), lần thử build trong khi manual host giữ DLL (`loss-final.log`, `loss-count-barrier.log`) là lỗi hạ tầng/thứ tự chạy, không tính là red nghiệp vụ. Đã dừng host và chạy lại tuần tự.
- Lần bổ sung216case có212pass/4fail tại setup SQL vì fixture đổi status mà còn approval metadata, vi phạm CHECK hiện hữu (`loss-acceptance-final.log/.trx`). `196ee78` sửa metadata và `0be8d16` thêm finally dọn phiếu mở để tránh nhiễu case khác; giữ expected, không sửa code/schema production. Một lượt chạy trung gian được dừng để thêm cleanup, không tính nghiệm thu. Kết quả xác minh cuối dùng log `loss-verified-final`.
- Barrier approval thật dùng khoảng ngày theo ngày chạy CI và clock test trước5phút, gồm cả ngày trước để ổn định khi qua nửa đêm Việt Nam. F1/expected100 và production không đổi; không buộc approval thật phải thuộc ngày09/12/2026 mãi mãi. Xác minh riêng harness này ở `loss-barrier-calendar.log/.trx`.

## Môi trường và kiểm tra tự động

.NET SDK 10.0.101, SQL Server 2022 Testcontainers riêng, schema SQL V001…V005, JWT thật. HTTP đọc report qua WebApplicationFactory, thay duy nhất TimeProvider trong test; API ghi chứng từ là process thật trên cùng database test. Production dùng giờ hệ thống. Frontend Vitest/jsdom, build TypeScript/Vite, ESLint. Không đọc secrets để kết nối database của người dùng.

| Lần chạy | Kết quả / bằng chứng local (ignored) |
| --- | --- |
| Hồi quy đầu | 207/207 backend, `loss-regression.log/.trx` |
| Bổ sung primary 0/NULL và mismatch | 209/209 backend, `loss-regression-final.log/.trx` |
| Hồi quy cuối | **216/216**, 0failed/0skipped; 60 Loss +156 hồi quy; `loss-verified-final.log/.trx`, thời gian test1m57s |
| Frontend cuối | **103/103**, 8 files, `loss-frontend-final.log`: 26 Loss +1 auth return mới, 76 hồi quy |
| Frontend build/lint | Pass, `loss-build-final.log`, `loss-lint-final.log`; không warning build |
| Manual host | 1 pass chỉ xác nhận phục vụ và dispose, không cộng vào acceptance; `loss-review-host.log/.trx` |

Lệnh tái hiện:

```powershell
dotnet test backend/FoMart.Tests --filter 'Category!=Manual' --logger 'trx;LogFileName=loss.trx' --results-directory backend/TestResults
cd frontend
npm.cmd test
npm.cmd run build
npm.cmd run lint
```

## Đối chiếu các case API đã khóa

| Case | Bằng chứng / giới hạn |
| --- | --- |
| LS-01…02 | Anonymous401; staff403 cả bật/tắt xem vốn; owner200 |
| LS-03…05,15 | F1: known7702/fullNULL,9lines/7docs/5SP; reasonadjust−1, product/location0; source4501/3201; distinct không đếm moves |
| LS-06…08 | Bốn lý do xuất hủy, ba lý do kiểm kê âm; loại unrecorded_sale |
| LS-09,27 | Diff0 có normalize không thành loss; diff dương không có snapshot (rollback/retry); âm unrecorded_sale vẫn có snapshot nhưng report loại. Chưa có assertion riêng cho mọi đường bỏ qua dòng chưa đếm |
| LS-10 | Pass: API pending/reject và fixture pending/rejected/counting/submitted/cancelled; fixture tuân thủ CHECK và dọn trạng thái mở trong finally |
| LS-11…14 | Primary100 thay400 dù normalize có NULL; legacy mixed thiếu căn cứ; legacy sạch multi-lot/NULL/0; thiếu moves/sai tổng/sai snapshot không fallback; location mismatch toàn dòng |
| LS-16…18 | Pass: ngày duyệt, biên ms/ngày VN, T đọc một lần/UTCZ, required/future/overflow/366 ngày, qua năm/ngày nhuận |
| LS-19…23 | Round từng scope, adjustment toàn nhóm cả trang rỗng, số tiền19999999999999800000, paging26/SP,size50, empty/unknown-only, tên/unit hiện tại/inactive và vốn lịch sử |
| LS-24…26 | API thật owner autoapprove, staff pending→approve/reject, count âm tạo snapshot; primary hỗn hợp known100 +known0 +unknown2 được lưu đúng |
| LS-28 | Rollback sau snapshot dòng đầu khi dòng sau lỗi, retry đúng một snapshot; duplicate409; CHECK qty; role app bị deny UPDATE/DELETE; ledger không sai lệch |
| LS-29 | So sánh audit stock_moves/stock/lots/count_lines/snapshots/sales trước/sau cả3view, không write/backfill |
| LS-30 | Pass: barrier disposal trước/sau commit; giữ application lock trong trigger test tại INSERT primary snapshot của approval thật. Ba view trước commit rỗng, sau commit summary/item/source/adjustment nhất quán với loss100, đúng1snapshot và3moves (primary/normalize). Trigger/gate dọn trong finally; xác nhận runtime ở log cuối |

## UI thực tế và E2E

Dùng skill computer-use native `@oai/sky` qua node_repl, không Playwright/CDP/browser script. Cửa sổ người dùng mở riêng `FoMart - Google Chrome`, địa chỉ `http://127.0.0.1:5188`, proxy API Testcontainers. Ảnh và cây accessibility khớp trong các lần xác nhận dưới đây. Không lưu screenshot hay token vào repo.

| Case | Quan sát thực tế |
| --- | --- |
| LS-UI-01/20 | Đăng nhập tài khoản dev owner, mở Tổn thất từ sidebar; 4 tab tác vụ ở390px. Staff/menu guard và auth return là component/API, chưa thao tác staff qua browser lần này |
| LS-UI-02/03/15 | Reason7nhóm,known7702/fullNULL,3dòng thiếu,source4501/3201,adjust−1. Product5nhóm với A5chai/unknown1/known4201 và E3chai/unknown3/known0, adjust0. Location Kệ5001/Kho2701, adjust0. Bảng/thẻ đọc được; mã phân biệt hai tên trùng |
| LS-UI-04…14 | Component kiểm draft/submit/group giữ appliedrange, querykey/AbortSignal/late response, cache/loading/error/retry/empty/zero/NULL, paging/coarsen/history. Auth deep link riêng giữ đầy đủ query. Chưa chạy đầy đủ các trạng thái này qua Chrome |
| LS-UI-16 | Component tiền BigInt vượtInt64. Browser mới fixture F1; chưa chạy tên rất dài/số tiền cực lớn qua từng viewport |
| LS-UI-17 | Chrome responsive chiều cao844, rộng320/390/768/1024/1440: bộ lọc320/390, summary/thẻ320/390/768, bảng sản phẩm1024/1440 và header/form1440. Đọc được, tiền/cảnh báo xuống dòng; chưa phải mọi view × mọi viewport. Ở320px tab thứ4 thuộc khung tác vụ cuộn ngang hiện có. **Zoom200% chưa chạy** |
| LS-UI-18 | Source label/aria-invalid/group/status, component semantic assertions. Đã thấy focus outline nút Làm mới khi dùng phím, nhưng chưa xác nhận trọn thứ tự Tab/Space; **keyboard acceptance và screen reader chưa chạy đủ**, không đánh pass từ source |
| LS-UI-19 | Cùng database test: receipt5×100 → staff xuất hủy2 pending giữ7702 → approve tăng7902 → bấm Làm mới bằng CUA thấy7902,10lines/8docs/6SP,source4701/3201,location5201/2701; ledger0violation. `TestResults/loss-e2e.json` chỉ lưu số liệu/IDs. Count âm+normalize100 được API test, **chưa đối chiếu riêng chuỗi đó qua browser** |

Console có401 `/api/auth/refresh` trước đăng nhập test do phiên cũ trên origin, không phải lỗi endpoint loss. DevTools còn báo2 possible improvements chưa phân loại. Không tuyên bố console sạch.

Lần đầu auto-review từ chối đọc cửa sổ tiêu đề GitHub ngoài phạm vi localhost; dừng, yêu cầu đúng cửa sổ. Sau người dùng mở FoMart riêng mới tiếp tục. Cuối lượt có user input và một ảnh VS Code không khớp AX Chrome; dừng thao tác dựa trên trạng thái cũ, không dùng ảnh đó làm bằng chứng UI. Manual host/database test đã dispose bằng stopfile được kiểm tra nằm trong workspace. Không sửa dữ liệu người dùng.

## Review độc lập và polish

Impeccable theo PRODUCT/DESIGN, chế độ Operate. Theo hạn chế CLAUDE, không chạy launcher/binary/scripts/context/detector; đọc trực tiếp các reference. Không có kết quả detector/JSON/rule counts để tuyên bố0finding.

Assessment A (source-only, hoàn tất trước nhận Assessment B):29/40, không P0/P1,3P2: cảnh báo distinct thiếu ở reason, copy có jargon, nút submit chưa nổi bật. Đã thêm test red reason rồi sửa cảnh báo mọi view, bỏ “distinct” khỏi UI/giải thích dữ liệu cũ và vốn0đ, dùng một nút submit brand. CUA xác nhận cảnh báo và nút chính.

Assessment B cô lập, không đọc A: chưa thấy correctness/security P0/P1 có bằng chứng; ghi rõ gaps primary0/NULL, metadata mismatch, concurrency thực và nghiệm thu browser. Đã bổ sung test tương ứng và ghi giới hạn browser ở trên. Reviewer không chạy detector/browser và không thể thay bằng chứng runtime. Không gán điểm contrast/screen reader từ source.

Giữ PR triển khai draft vì còn nghiệm thu browser nêu rõ. Chưa test thiết bị thật, screen reader, đa trình duyệt, mọi tổ hợp paging/error/cache/calendar/viewport hoặc hiệu năng dữ liệu lớn. Dashboard online chưa cập nhật do không có ArtifactData. Sau bàn giao, module mới kế tiếp là Tỷ lệ ghi nhận; không backfill toàn bộ module cũ.

Đã push và mở [draft PR #33](https://github.com/lhknguyen15/FoMart/pull/33) vào develop. CI sẽ chạy trên head sau khi tài liệu này được push; trạng thái lúc ghi chưa phải CI pass. Người dùng tự review/merge. Chỉ dừng Vite5188 do lượt review này khởi tạo, không tác động devserver5173 của người dùng.
