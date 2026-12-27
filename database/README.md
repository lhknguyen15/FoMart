# database/

Schema của FoMart theo hướng database-first. Thiết kế nằm ở [docs/database.md](../docs/database.md), lý do ở [docs/adr/0002-database-design.md](../docs/adr/0002-database-design.md).

| File | Nội dung |
| --- | --- |
| `00_create_database.sql` | Tạo database (collation `Latin1_General_100_CI_AI`), bật `READ_COMMITTED_SNAPSHOT`. T-SQL thuần, chạy thẳng trên master được; tên database ở biến `@DatabaseName` |
| `migrations/V001__initial_schema.sql` | Schema, sequence, index, trigger, view, role `fomart_app` |
| `migrations/V002__required_data.sql` | Cấu hình cửa hàng và vị trí "Kệ bán" mặc định |
| `migrations/V003__fix_filtered_unique_indexes.sql` | Sửa 3 filtered unique index để EF scaffold đúng quan hệ một-nhiều (`Product.ProductUnits`, `Product.Lots`) |
| `migrations/V004__sequence_no_cache.sql` | Sequence mã chứng từ không cache |
| `migrations/V005__count_primary_loss_snapshots.sql` | Snapshot phần kiểm kê mất thực trước cân bằng lô; CHECK/PK/FK và quyền SELECT/INSERT, DENY UPDATE/DELETE; không backfill |
| `seed/dev_sample_data.sql` | Dữ liệu mẫu dev: 2 tài khoản, 5 sản phẩm, 1 phiếu nhập đã hoàn tất |
| `migrate.ps1` | Chạy các migration chưa áp dụng theo thứ tự, kiểm checksum |

## Chạy

Cần Docker Desktop và `sqlcmd` trên máy.

```powershell
Copy-Item .env.example .env                  # lần đầu: đặt MSSQL_SA_PASSWORD riêng trong .env
docker compose up -d                         # SQL Server 2022 tại localhost,14330 (container fomart-sqlserver)
./database/migrate.ps1 -Docker -Seed         # tạo database FoMart + dữ liệu mẫu
```

Chuỗi kết nối cho API (đặt bằng User Secrets, không ghi vào `appsettings.json`):

```
Server=localhost,14330;Database=FoMart;User Id=sa;Password=<MSSQL_SA_PASSWORD>;TrustServerCertificate=True
```

Khóa ký JWT cho API (một lần, chuỗi ngẫu nhiên ≥ 32 ký tự):

```powershell
dotnet user-secrets set "Jwt:SigningKey" "<chuỗi ngẫu nhiên dài>" --project backend/FoMart.Api
```

Dùng SQL Server cài trên Windows thay cho Docker: `./database/migrate.ps1 -Seed` (Windows auth), hoặc `-Server ... -User ... -Password ...`.

Làm lại database từ đầu: `docker compose down -v` (xóa cả volume dữ liệu), rồi `up -d` và migrate lại.

Tài khoản trong dữ liệu mẫu: chủ tiệm `0900000001` / `Test@123` (PIN `1234`), nhân viên `0900000002` / PIN `1234`.

## Thay đổi schema

1. Thêm file mới `migrations/V003__mo_ta_ngan.sql`, bắt đầu bằng `SET XACT_ABORT ON; BEGIN TRANSACTION;` và kết thúc bằng `COMMIT`. Không sửa file đã áp dụng.
2. `./database/migrate.ps1`
3. Scaffold lại EF Core (lệnh ở docs/database.md mục 6), build, chạy test.

## Sao lưu hằng ngày trên Windows (NFR-11)

`backup.ps1` dành cho database `FoMart` trong container Compose `fomart-sqlserver`. Lịch mặc định chưa bật. Chỉ đăng ký từ thư mục dự án ổn định có script này, vì Task Scheduler sẽ gọi lại đúng đường dẫn đó. Cần Windows PowerShell 5.1 cho phép chạy script, người dùng đã đăng nhập, Docker Desktop đang chạy và đủ dung lượng cả trong volume SQL lẫn trên máy.

```powershell
# Chạy một lần khi cần, mặc định ghi vào $HOME\FoMartBackups
.\database\backup.ps1

# Tùy chọn đăng ký lịch theo giờ máy. Chọn thư mục riêng ngoài repo.
.\database\backup.ps1 -ScheduleDaily -At '21:00' -Destination 'D:\FoMartBackups'

# Xem lần chạy gần nhất, kết quả và lịch kế tiếp
Get-ScheduledTaskInfo -TaskName FoMart-DailyBackup

# Tắt lịch khi không sử dụng
Disable-ScheduledTask -TaskName FoMart-DailyBackup
```

Đăng ký lịch không chạy sao lưu ngay. Nếu lỗi, lịch thử lại tối đa ba lần, cách nhau 15 phút. Kiểm tra `LastRunTime`, `LastTaskResult` (0 khi thành công) và tệp mới mỗi ngày. Nếu lỗi, kiểm tra container, dung lượng, quyền ghi và chạy thủ công để đọc thông báo.

SQL Server tạo bản đầy đủ nén bằng `COPY_ONLY` và `CHECKSUM`, sau đó chạy `RESTORE VERIFYONLY`. Script so SHA-256 của tệp trong container với bản sao trên Windows trước khi đổi đuôi từ `.partial` sang `.bak`. Tên tệp chứa giờ UTC và mã riêng. Chỉ dọn tệp tạm của lần chạy, không tự xóa bản sao lưu cũ. Nếu tiến trình bị ngắt đột ngột, cần kiểm tra tệp tạm còn sót.

Tệp có dữ liệu kinh doanh và tài khoản. Giới hạn quyền đọc, sử dụng ổ đĩa mã hóa, định kỳ chuyển bản sao sang nơi lưu độc lập và theo dõi dung lượng. Bản sao này không bao gồm cấu hình máy chủ, khóa bí mật hoặc hóa đơn ngoại tuyến chưa đồng bộ. Đồng bộ quầy trước giờ sao lưu.

**Phạm vi kiểm tra ngày 25/12/2026.** Đã kiểm tra cấu hình lịch và luồng sao chép với Docker giả lập, gồm lỗi sai SHA-256. Chưa đăng ký lịch thật, chưa chạy sao lưu SQL thật, chưa kiểm tra máy tắt hoặc mất kết nối. Cần phục hồi thử trên SQL Server riêng và đối chiếu hóa đơn, tồn kho trước khi sử dụng tại tiệm. VERIFYONLY chưa đủ để xác nhận phục hồi nghiệp vụ thành công.
