# Hợp đồng lãi gộp được khóa trước implementation

01/12/2026, theo PR #24 và yêu cầu thực hiện module mới. Expected F1/R và GP/UI trong gross-profit-test-plan không đổi. D2 chọn cộng số chính xác rồi làm tròn một lần cho từng phạm vi.

`GET /api/reports/gross-profit?from=yyyy-MM-dd&to=yyyy-MM-dd`, owner, envelope chung; query như Revenue, tối đa 366 ngày đến hôm nay VN. Response data:

- `from`, `to`, `updatedAt` UTC Z.
- `summary`: `revenue`, `paidCount` distinct, `lineCount`, `knownRevenue`, `unknownRevenue`, `unknownLineCount`, `isComplete`, `knownCost`, `knownProfit`, `cost` nullable, `profit` nullable.
- `products`, `categories`: mỗi dòng `kind` (`product`/`category`/`uncategorized`/`undeclared`), `id` nullable, `name`, `totals` cùng summary. Sort revenue giảm, kind ordinal rồi id tăng. Tên/nhóm hiện tại.
- `productAdjustment`, `categoryAdjustment`: `cost` = summary.knownCost − tổng group.knownCost; `profit` = summary.knownProfit − tổng group.knownProfit. Nhóm đủ hay thiếu đều dùng phần biết để đối chiếu. Không suy ra cost/profit đầy đủ từ partial.

`knownCost = RoundAway(sum(cost_total != NULL))`, `knownProfit = knownRevenue − knownCost`. `cost`/`profit` là knownCost/knownProfit nếu unknownLineCount=0, ngược lại NULL. Dòng NULL 0 đồng vẫn incomplete. Nhóm trống có summary 0/complete. Money dùng long; exact cost decimal; không join các lô để nhân dòng.

F1 summary: revenue=61000, paidCount=lineCount=7, knownRevenue=41000, unknownRevenue=20000, unknownLineCount=2, isComplete=false, knownCost=33000, knownProfit=8000, cost=profit=NULL. Adjustments 0.

R: 2 sản phẩm cùng một nhóm, một hóa đơn; mỗi dòng revenue=1, cost_total=0.5. Summary revenue=2, paidCount=1, lineCount=2, knownCost=1, knownProfit=1, complete=true. Products mỗi cost=1/profit=0; productAdjustment cost=-1/profit=1. Category cost=1/profit=1; categoryAdjustment 0.

Phân trang UI 30 nhóm, API trả nhóm đã aggregate trong khoảng. Chưa có filter nhân viên/Excel/tỷ suất lãi. Frontend không tính lại summary/adjustment. Sau commit test, không đổi expected nếu chưa được người dùng duyệt lại.
