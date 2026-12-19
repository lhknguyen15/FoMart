# UC-11 · Quản lý nhân viên và đổi ca

20/12/2026 · **Chờ duyệt R1–R6 và các ca bên dưới.** Nền `develop` tại `f73ce85` sau PR #42. Tất cả ca UC-11 trong kế hoạch này **chưa chạy**.

[UC-11, SC-01, SC-15, BR-08, BR-15, NFR-01/08/09](spec.md) · [Hiện trạng Auth](module-notes/auth.md) · [Quy trình](dev-workflow.md) · [Playwright](browser-testing.md)

Chủ tiệm tạo nhân viên, nhân viên vào ca bằng PIN. Khi khóa tài khoản hoặc đặt lại PIN, chủ tiệm kiểm soát được cả những máy đang đăng nhập. Chứng từ cũ vẫn gắn với đúng người lập.

## 1. Hiện trạng và quyết định đề xuất

`UserController` đã giới hạn bốn thao tác cho owner. `UserService` đang lưu trạng thái khóa rồi mới thu hồi refresh token, đặt lại PIN chỉ đổi hash. Theo ghi chú Auth, access token cũ có thể dùng thêm tới 30 phút. SC-01 đã nhớ người dùng trên máy. Frontend chưa có trang quản lý nhân viên.

| Mã | Đề xuất cần duyệt |
|---|---|
| R1 | Mở **Nhân viên** tại `/cai-dat/nhan-vien` cho chủ tiệm, có đường vào trên cả điện thoại và desktop. Chỉ hiển thị staff, kể cả đã khóa. Giữ API chủ tiệm hiện có. Tách thông tin cửa hàng, VietQR, ngưỡng, tự khóa khi không dùng và vị trí kho sang phần sau. |
| R2 | Tạo bằng tên, điện thoại, PIN và xác nhận PIN. Tên sau bỏ khoảng trắng hai đầu dài 1–100 ký tự, không gửi tên thô trên 100 ký tự. UI nhận 8–15 ký tự gồm chữ số ASCII và tối đa một dấu + ở đầu. Giữ số 0 đầu, không đổi 0 thành +84. So trùng nguyên chuỗi trên mọi vai trò và trạng thái. Giữ tương thích API đăng nhập hiện hành. |
| R3 | PIN là chuỗi 4–6 chữ số ASCII, giữ 0 đầu. UI chỉ tạo staff, không đặt mật khẩu, không sửa số điện thoại, vai trò hoặc xóa tài khoản. Cho đổi tên và đặt lại PIN khi hoạt động. Với tài khoản khóa chỉ cho mở khóa sau xác nhận. |
| R4 | Khóa hoặc đặt lại PIN thành công làm mất hiệu lực mọi access và refresh token cũ của nhân viên từ yêu cầu kế tiếp, kể cả sau mở khóa. Đổi tên giữ phiên. Thay đổi và thu hồi phải cùng thành công hoặc cùng thất bại. Mở khóa giữ PIN hiện hành. Không cam kết xóa dữ liệu trên máy đang ngoại tuyến. |
| R5 | Ngăn máy thứ hai vô tình mở khóa bằng dữ liệu cũ. Đề xuất thêm trường phiên bản không chứa bí mật vào UserResponse và bắt buộc gửi phiên bản hiện tại khi sửa staff hoặc reset PIN. Thiếu hoặc sai phiên bản trả 409, tải lại trước khi thao tác mới. Đây là thay đổi hợp đồng ghi cho client cũ, cần duyệt trước khi áp dụng. |
| R6 | SC-01 chỉ nhớ người từng đăng nhập trên máy, không cung cấp danh bạ công khai. Khi bị thu hồi, xóa phiên và cache riêng lúc phát hiện 401 và refresh thất bại. Có thể còn tên trong danh sách đổi ca, đăng nhập lại phải qua máy chủ. Không mở rộng quyền xem báo cáo hoặc giá vốn. |

## 2. Dữ liệu và kết quả độc lập

SQL Server Testcontainers mới với migration và seed thử nghiệm. Mỗi ca ghi có dữ liệu riêng hoặc dựng lại trạng thái ban đầu. Dùng ID trả từ fixture, không cố định ID SQL. Không sửa fixture F1 của job browser hiện có. Các số và PIN dưới đây chỉ là dữ liệu giả.

| Mã | Trạng thái đầu |
|---|---|
| O | Chủ duy nhất đang hoạt động. Hai browser context O1, O2 cùng tài khoản. |
| A | Nhân viên An, 0901100001, PIN 0042, hoạt động. A1 và A2 đăng nhập riêng. Một hóa đơn đã thanh toán 37.000đ do A lập. |
| B | Nhân viên An, 0901100002, PIN 123456, khóa. Chưa có phiên. |
| C | Nhân viên Bình, 0901100003, PIN 12345, hoạt động. C1 đang đăng nhập. |
| D | Chưa tồn tại. Tạo nhân viên Đào, 0901100004, PIN 001234. |

F1 gồm đúng O, A, B, C. API mặc định trả 3 tài khoản, gồm cả khóa trả 4. UI nhân viên có 3 dòng, 2 hoạt động, 1 khóa. Tìm “An” ra A và B. Tạo D thành công có 4 nhân viên, 3 hoạt động. F0 chỉ có O. Không suy ra expected từ response đang kiểm thử.

## 3. API, dịch vụ và SQL

Các đường dẫn dưới `/api/users` dùng bearer owner. Kiểm tra cả HTTP status và dữ liệu trong `dataResponse`. Khi lỗi, so trạng thái và số bản ghi trước/sau. Dùng xUnit, API và SQL thật. Mô phỏng lỗi lưu ở ranh giới giao dịch trong môi trường test.

| ID | Thao tác | Kết quả cần thấy |
|---|---|---|
| A01 | Gọi GET, POST, PUT /{id}, PUT /{id}/pin bằng payload hợp lệ khi thiếu phiên rồi bằng C | Lần lượt 401 và 403 trên từng endpoint. Không lộ danh sách hay thay đổi dữ liệu. |
| A02 | O đọc mặc định và `?includeInactive=true` | 200 đúng F1, phân biệt hai An bằng ID. Không trả PIN, mật khẩu, hash hay token trong response quản trị. |
| A03 | POST D với role staff, không password | 201, active, hasPin đúng, hasPassword sai. Một dòng với hash khác PIN, đăng nhập 001234 thành công, 1234 thất bại. |
| A04 | Tách ca tên trắng, 1/100/101 ký tự, điện thoại 7/8/15/16 chữ số, PIN thiếu/rỗng/3/4/5/6/7 số, chữ hoặc khoảng trắng | Mỗi lần chỉ đổi một trường. Biên hợp lệ 201, còn lại 400. Tên có khoảng trắng ngoài được lưu đã trim. |
| A05 | Dùng lại số O, A hoặc B. Hai request đồng thời tạo D | Từng số đã có trả 409. Khi đua ghi chỉ một 201 và một 409, đúng một dòng D, không lộ lỗi SQL. |
| A06 | Đổi tên A thành An Mai, thử thay phone và role qua PUT | 200 cho đổi tên, ID, phone, role giữ nguyên. A1 vẫn hoạt động. Hóa đơn 37.000đ vẫn cùng created_by và báo cáo theo ID hiển thị tên mới. |
| A07 | PUT tên hoặc PIN cho ID không tồn tại. Khóa O cuối cùng | 404 cho từng ID thiếu. 409 khi khóa O, còn đúng một chủ hoạt động. |
| A08 | O khóa A, thử PIN đúng, sai, số không có qua POST /api/auth/login-pin | PUT 200. Các đăng nhập đều 401 với cùng thông báo. C và O vẫn dùng được. Chứng từ, doanh thu và tồn kho không đổi. |
| A09 | Sau khóa, trên cả A1 và A2 gọi GET /api/auth/me, GET /api/sales và POST /api/auth/refresh | Trước khóa kiểm tra quyền đọc 200. Sau khóa mọi lần dùng token cũ trả 401, SQL không còn refresh token hoạt động của A. |
| A10 | Mở khóa A rồi thử lại token cũ trước khi đăng nhập mới | Token cũ vẫn 401. PIN 0042 cấp phiên mới 200, truy cập đúng quyền staff. |
| A11 | PUT /{A}/pin thành 000056. Lặp kiểm tra A09, thử PIN cũ và mới | 200, hash đổi, phiên cũ bị thu hồi. PIN 0042 trả 401, 000056 trả 200. PIN sai định dạng trả 400 và giữ nguyên hash, phiên. |
| A12 | O1 khóa A, O2 dùng phiên bản cũ sửa tên hoặc đặt PIN. Thử bỏ phiên bản. Thử đặt PIN cho B đang khóa | 409, A vẫn khóa, không đổi tên hoặc PIN. B vẫn khóa và giữ PIN. Hai ghi cùng phiên bản chỉ một thành công. |
| A13 | Gây lỗi sau cập nhật nhưng trước khi hoàn tất thu hồi phiên, riêng cho khóa và reset PIN | Không trả thành công. Trạng thái, PIN và phiên cũ giữ nguyên. Kiểm tra từ kết nối SQL khác sau rollback. |
| A14 | Cho refresh chạy đua với khóa hoặc reset PIN | Nếu refresh thắng trước, cặp vừa cấp cũng bị vô hiệu sau khi thao tác quản trị hoàn tất. Nếu thua, refresh trả 401. Không còn phiên cũ dùng được. |

## 4. Luồng và giao diện đề xuất

```text
Desktop ≥ 1024 px
Nhân viên                             [+ Thêm nhân viên]
[Tìm tên hoặc số điện thoại]          [Tất cả ▾]
Tên            Điện thoại    Trạng thái       Thao tác
An             0901100001    Hoạt động        [Quản lý]
An             0901100002    Đã khóa          [Mở khóa]

Điện thoại / tablet                   Thêm nhân viên
Nhân viên             [+ Thêm]        Họ tên         [          ]
[Tìm tên hoặc số điện thoại  ]        Số điện thoại  [          ]
[Tất cả ▾]                            PIN             [••••      ]
An · Hoạt động                        Nhập lại PIN    [••••      ]
0901100001          [Quản lý]         [Hủy]              [Tạo]
```

Chọn Quản lý → đổi tên, đặt lại PIN hoặc khóa. Xác nhận khóa và đặt lại PIN nêu tên, số điện thoại và ảnh hưởng đến các máy đang đăng nhập. Hủy quay lại đúng dòng. Tạo thành công không tự đăng nhập nhân viên trên máy chủ tiệm.

| ID | Ca component / trình duyệt | Expected |
|---|---|---|
| U01 | O, C và khách mở menu hoặc nhập URL trực tiếp | O mở được. C không có mục, thấy thông báo thiếu quyền và không gọi users. Khách chuyển sang đăng nhập. |
| U02 | Đang tải, F0, F1, tìm không khớp, mất mạng rồi thử lại | Phân biệt năm trạng thái. F0 có nút thêm. Không hiển thị lỗi dưới dạng danh sách rỗng. |
| U03 | Tìm An, lọc khóa, xóa lọc, chọn theo số | Đúng số dòng F1. Mở B không đổi A. Tên dài 100 ký tự không che thao tác. |
| U04 | Tạo D, nhập PIN không khớp, dấu + ở giữa hoặc lặp, thử số có + đầu hợp lệ, bấm gửi hai lần | Sai thì báo ngay tại trường, không POST. Đúng chỉ POST một lần, không gửi PIN xác nhận. Sau thành công thấy D kể cả reload. |
| U05 | Trùng số, lỗi mạng sau gửi hoặc 500 | 409 chỉ ra trường số điện thoại. Không tự gửi lại khi chưa rõ kết quả. Cho tải lại danh sách, giữ tên và số, xóa PIN. |
| U06 | Đổi tên, hủy hoặc xác nhận khóa và mở khóa | Hủy không gửi. Khi chờ khóa nút gửi. Chỉ đổi trạng thái sau thành công. Xung đột R5 báo tải lại, không ghi đè. |
| U07 | Reset PIN và đóng/mở lại form | PIN luôn che, nhập được số 0 đầu. Không để PIN trong URL, cache lưu bền, log, thông báo, form mở lại hay bằng chứng chia sẻ. |
| U08 | O thoát rồi C vào trên cùng máy, bấm Back và mở lại đường dẫn | Không thấy dữ liệu quản lý cũ kể cả khi đang tải. C không mở được báo cáo lãi gộp. |
| U09 | Tab, Shift+Tab, Enter, Escape, trình đọc màn hình | Nhãn và lỗi liên kết đúng trường, focus thấy rõ, không kẹt bàn phím. Đóng trả focus, hành động nguy hiểm không tự xác nhận, trạng thái có chữ. |
| U10 | 320/390/768/1024/1440 px và zoom trình duyệt 200% | Menu có đường vào, danh sách và form không tràn ngang, nút chính tối thiểu 48 px, bàn phím ảo không che nút lưu. Kiểm tra zoom và thiết bị thật riêng. |

## 5. Playwright và nghiệm thu

Trước mọi thao tác ghi, kiểm tra mã cửa hàng tạm qua proxy. Dùng các context độc lập, chờ sự kiện mạng và trạng thái UI. Không dùng token giả trong các ca E2E. Tắt trace, ảnh và video khi nhập bí mật. Không đưa thông tin đăng nhập vào báo cáo.

| ID | Luồng xuyên suốt | Đối chiếu |
|---|---|---|
| E01 | O tạo D trên UI → tải lại → D đăng nhập bằng PIN ở máy khác → đăng xuất → chọn tên D để vào ca | A03, U04, U08. O vẫn là chủ, D là staff. Máy mới không hiện danh bạ. |
| E02 | A1 và A2 đang dùng → O khóa A → hai máy thao tác → O mở khóa → A đăng nhập lại | A08–A10, U06. Cả hai về đăng nhập, không tự khôi phục phiên cũ. |
| E03 | O đặt lại PIN cho A → dùng máy đã nhớ A thử PIN cũ, rồi PIN mới | A11, U07. Từ chối PIN cũ, vào đúng A với PIN mới. |
| E04 | O1 và O2 cùng mở A → O1 khóa → O2 gửi sửa tên | A12, U06. UI báo xung đột, tải lại vẫn khóa. |
| E05 | Chạy U01, U03 và mở form trên F1 ở cả năm chiều rộng | Kiểm tra tràn ngang, thao tác bàn phím và phân quyền. Đối chiếu wireframe bằng Computer Use. Dùng component test cho các trạng thái U02. |

Sau duyệt, khóa kế hoạch bằng commit. Viết xUnit, Vitest và Playwright trong các thư mục test hiện có trước mã tính năng. Ghi nhận ca đã đạt trên nền cũ riêng, xác minh RED đúng hành vi còn thiếu cho ca mới. Chốt thiết kế thu hồi phiên, tương thích client và nhu cầu migration trước khi thay schema. Không chạy migration trên database kinh doanh trong bước này.

Báo cáo theo ID, commit, fixture, kết quả thực tế và bằng chứng. Dùng Chrome DevTools kiểm tra network, console và lỗi bố cục trên môi trường tạm. Các ca chưa chạy, kể cả zoom, trình đọc màn hình và thiết bị thật, ghi rõ **Not run**. Chỉ đề nghị nghiệm thu khi đủ ca bắt buộc và hồi quy liên quan đạt.
