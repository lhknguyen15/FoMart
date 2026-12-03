# Contract Hàng tồn lâu khóa trước implementation

03/12/2026. Người dùng yêu cầu “Tiếp theo” sau khi trình PR #28: chấp thuận SM-D1…D5, fixture/expected và wireframe tại kế hoạch `244f69e`. Không coi đây là xác nhận PR #28 đã merge. Contract này và test được commit riêng trước code, expected giữ nguyên.

- Owner `GET /api/reports/slow-moving?days=30&page=1&pageSize=25`; default30/1/25, days1…365, page>=1, pageSize25/50, invalid400/anonymous401/staff403. Envelope hiện có.
- Chụp T một lần bằng TimeProvider. Date VN tại T, windowFrom=date−(days−1); chỉ paid hiện tại có paid_at<=T. Không có lần bán trong [windowFrom00:00VN,T] và netstock>0 thì có trong báo cáo. Never sold vẫn có kể cả nhập mới, lastPaidAt/idleDaysNULL.
- Tồn SUM BIGINT mọi stock row (kể cả âm). HasNegativeStock nếu có dòng âm. Sale zero revenue/base_qtyNULL vẫn tính khi có product_id; undeclared không nối theo tên. Không suy tồn từ sale hoặc tuổi lô.
- Metadata hiện tại, inactive vẫn có. Sort never trước rồi ngày bán cuối VN ASC, ID ASC khi cùng ngày. Không sort phụ theo giờ/qty/revenue. Summary toàn tập, trang vượt cuối[], emptytotalPages0.
- Data: date,days,windowFrom,updatedAt(T UTCZ),page,pageSize,totalCount,totalPages,summary{productCount,neverSoldProductCount,negativeStockProductCount},items[{productId,name,categoryId?,categoryName?,baseUnitName,baseQty:string,lastPaidAt:UTCZ|null,idleDays:int|null,hasNegativeStock:bool}]. Không có summaryqty, giá vốn/tiền hoặc tuổi lô.
- Tồn/lần bán/summary/page cùng DB snapshot; tiền/contract report cũ không đổi. Không ghi kho hoặc snapshot bán. Không tải toàn bộ lịch sử sales/stock về service để join.
- UI `/bao-cao/ton-lau`, owner menu,4tab mobile; URLdays/page/pageSize, RHF/Zod draft N, preset7/30/60/90, phân trang25/50. ĐổiN/size resetpage1; deep link trang vượt cuối có nút về1; refresh làm co trang thì tự về1. BigIntqty, NULLnhãn rõ, stale/loading/error có phản hồi nhìn thấy. Theo wireframe/20caseUI ở plan.

Test host dùng SQL Server container và [WebApplicationFactory/ConfigureTestServices](https://learn.microsoft.com/en-us/aspnet/core/test/integration-tests?view=aspnetcore-10.0) để thay TimeProvider trong test; không thêm cấu hình đổi giờ production, không chỉnh clockOS. Clock cố định ban đầu `2026-12-03T05:00:00Z`; các biên khác điều khiển từ fixture. Oracle là expected viết tay trong kế hoạch.
