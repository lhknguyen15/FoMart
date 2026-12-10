# Tỷ lệ ghi nhận — bằng chứng thực thi

Ngày 09/12/2026. Người dùng duyệt “Duyệt”; khóa RR-D1…D5, fixture, expected, API contract và wireframe ở `e5c24d7` ([PR #34](https://github.com/lhknguyen15/FoMart/pull/34)). Nhánh `feature/report-recording-rate`, implementation `6ae4325`, [Draft PR #35](https://github.com/lhknguyen15/FoMart/pull/35). PR #34 chưa merge tại lúc xác minh tạo PR #35; nhánh tính năng chứa cả kế hoạch, không tự merge remote.

Test trước code: commit `37b1008` thêm HTTP tests và component tests. Chạy red ban đầu phát hiện lỗi fixture (created_by thiếu, CHECK reason/zero move, phiếu cũ chưa đóng và base unit thiếu ở case trước); sửa setup trước implementation, không đổi oracle. Frontend red 23 fail/2 pass: thiếu trang và owner navigation; staff navigation và bốn task tabs có sẵn nên pass. Không coi lỗi setup là red tính năng.

Red hợp lệ sau sửa fixture, commit `8e0768e`: 46/47 API fail vì thiếu route404, 1 pass (anonymous được middleware sẵn có xử lý); không còn lỗi SQL/setup. Log/TRX cục bộ: `backend/FoMart.Tests/TestResults/recording-rate-red.*`. 30 mục kế hoạch bung thành 47 lần chạy do theories; không phải 47 yêu cầu khác nhau.

## Kết quả tự động

| Bằng chứng | Kết quả / phạm vi |
| --- | --- |
| Toàn bộ HTTP regression, loại Category Manual | 263/263 pass, gồm 216 case cũ và 47 Recording Rate, `recording-rate-regression.trx`, 3m25s |
| Recording Rate sau review độc lập | 48/48 pass, `recording-rate-reviewed-green.trx`; thêm approval/concurrent commit coverage, pin paid_at fixture ổn định |
| Recording Rate cuối sau tách Domain rule | 48/48 pass, `recording-rate-final-green.trx`; build output riêng không cảnh báo, reviewer xác nhận arithmetic giữ nguyên |
| Frontend sau review | 132/132 pass toàn bộ 9 file; 28 Recording Rate component + 104 case liên quan/cũ, gồm login-return mới |
| Frontend production build/lint | Pass; build lại sau cùng khi bàn giao nếu source tiếp tục đổi |

HTTP truy vấn thật/JWT/SQL Server Testcontainers, migration thật trên database riêng. Expected lấy từ `e5c24d7`, không sinh từ implementation. RR-01…30 có assertion; RR-30 thêm 8 request đồng thời quanh price/cancel commit và 8 quanh approval commit, đối chiếu tuple summary/ngày/counts cũ hoặc mới. Test không khẳng định đã ép mọi lịch interleaving hoặc đo tải hệ thống.

Phát hiện và sửa: SQL GROUPING SETS có thể không trả row khi không có sự kiện; service tạo summary rỗng đúng oracle và đủ ngày. Test retry payment ban đầu chờ200 sai với contract Sales hiện hữu409; commit `6ede0a7` sửa request assertion, vẫn chốt doanh thu không nhân đôi, không sửa Sales. Review độc lập phát hiện test real sale phụ thuộc ngày thực: pin paid_at trong DB test sau confirm, giữ clock/range cố định và oracle R100. Daily component fixture được sửa đúng tiền/count/status của F1; thêm history range back/forward bỏ draft, login-return, timestamp chỉ đổi khi refresh thành công. Không đổi nghiệp vụ để test pass.

Trong lúc CUA host giữ DLL, một lần build test mặc định bị MSB3021/MSB3027 file lock: lỗi hạ tầng, không coi là red/green. Chạy bộ sau review với `--artifacts-path TestResults/recording-rate-verify-build` đạt48/48; output tách riêng, không dừng môi trường UI đang dùng.

## UI / CUA và giới hạn

Native Chrome tại HTTP127.0.0.1:5188, proxy tới API test riêng; đăng nhập owner mẫu và trở lại deep link from/to thành công. Đã đối chiếu AX trên API thật: F1 R46000/knownU15000/fullNULL/rateNULL,6dòng/5phiếu/4SP,1thiếu; từng ngày bp8108/8824/NULL/NULL/0/NULL, counts và zero/empty đúng. Không suy đây là mọi trạng thái UI đã pass.

Ảnh hợp lệ lưu cục bộ, không commit: `TestResults/rr-1440-top.png`, `rr-1440-days.png`, `rr-1024-days.png`, `rr-768-days.png`, `rr-320-top.png`, `rr-320-middle.png`, `rr-390-top.png`. Chrome Responsive height844, width tương ứng; fit-to-window có scale ảnh. 1440 thấy form/tổng và phần bảng;1024 thấy bảng/cảnh báo/pager;768 thấy thẻ ngày;320/390 thấy header/form,320 thêm summary/cảnh báo/thẻ đầu. Không coi mọi vùng/viewport/state đều đạt. AX đầy đủ không thay screen reader thật. 320 task tabs có cuộn ngang theo AppNav sẵn có, không mở backfill module cũ.

Đầu capture từng có ảnh VSCode không khớp cửa sổ Chrome; chỉ tiếp tục sau activate và ảnh/AX khớp. Sau đó công cụ báo thao tác người dùng, ảnh lại VSCode; dừng input khi chưa xác lập lại được. Không lưu các ảnh lệch làm bằng chứng UI. Nút refresh ngoài màn hình390 bị công cụ từ chối trước input, không coi thao tác đã thành công.

Reviewer độc lập theo Impeccable/new-work: source-only không thấy P0/P1, disposition `recapture` cho nghiệm thu render. Verdict pass trên7ảnh hợp lệ chỉ xác nhận các vùng nhìn thấy đúng oracle, giữ `fix`/giới hạn cho phần còn thiếu. F1M component fixture được sửa đồng nhất ngày03 U5000/D6000/bp1667, re-run28/28 component và lint pass; reviewer `ship` **chỉ với sửa fixture đó**, không phải toàn màn hình. Login-return qua RequireAuth có component contract và một lần native login→deep link thật; reload/đầy đủ history browser vẫn chưa nghiệm thu. Launcher/scripts/detector không chạy theo CLAUDE.

**Not run / chưa nghiệm thu:** tất cả viewport/state kết hợp còn lại, zoom200%, keyboard đầy đủ, screen reader thật/điện thoại thật, real API→browser sale/count/reprice/cancel, browser loading/error/invalidURL/paging/BigInt và F1M/reprice refresh. Component/API không thay những mục này. F1M được host API xác nhận R46000/U20000/bp6970, ledger0; chưa đối chiếu browser refresh nên chưa gọi đó E2E.

Không migration mới, không chạy test hoặc API write trên database người dùng. Thay đổi `frontend/package-lock.json` cục bộ giữ ngoài commit. Draft PR bàn giao cho người dùng; không tự merge hoặc phát hành. Dashboard online chưa cập nhật vì không có ArtifactData.

Sau CUA đã stop manual host bằng stop-file, fixture dispose API/container riêng và dừng Vite5188 do phiên này tạo. Không dừng container fomart-sqlserver hoặc tiến trình dev của người dùng. Manual host đã pass việc serve/dispose nhưng không tính nó vào số case nghiệm thu tự động. Host reset action-file khi khởi tạo để lệnh cũ không tự áp vào fixture lần sau.

CI tại implementation `6ae4325` đã xác minh success cả [push](https://github.com/lhknguyen15/FoMart/actions/runs/48272016670) và [PR](https://github.com/lhknguyen15/FoMart/actions/runs/48272112223). Sau đó tách công thức không đổi sang Domain/Rules theo CLAUDE và reset action-file của host; reviewer `ship` chỉ hai thay đổi đó, local final48/48 pass. CI của commit sau không suy từ lần success trước.
