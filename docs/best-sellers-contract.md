# Hợp đồng bán chạy khóa trước test/implementation

02/12/2026. Kế hoạch `f721cb1`, BS-D1…D5 được chấp thuận qua yêu cầu tiếp tục sau khi trình PR #26. PR kế hoạch chưa merge tại lúc khóa; không tự merge.

`GET /api/reports/best-sellers?from=yyyy-MM-dd&to=yyyy-MM-dd&metric=quantity|revenue&limit=10|20|50` chỉ owner, envelope chung. From/to bắt buộc, inclusive ngày VN, max 366 ngày, không tương lai; metric mặc định quantity, limit 10. Sai tham số 400, anonymous 401, staff 403.

Data: `from,to,metric,limit,updatedAt` UTC Z, `summary`, `items`.

- Summary: revenue, declaredRevenue, undeclaredRevenue, topRevenue, otherRevenue **chuỗi số nguyên thập phân**; paidCount, lineCount, productCount, undeclaredLineCount, undeclaredPaidCount, unknownQuantityLineCount, unknownQuantityProductCount là số nguyên count.
- Item: rank (1…N), productId, name, categoryId nullable, categoryName nullable, baseUnitName, baseQty (chuỗi số nguyên hoặc NULL), revenue (chuỗi số nguyên), paidCount, lineCount, unknownQuantityLineCount.
- Một dòng nguồn aggregate sale/product lấy SUM line_total BIGINT, SUM CAST(base_qty AS BIGINT), số dòng và dòng qty NULL; tên/nhóm/đơn vị cơ sở hiện tại. Không join stock_moves/lots để nhân dòng. Không trả thông tin vốn.
- Summary đếm hóa đơn distinct từ cùng tập dòng nguồn với items; chưa khai báo không xếp hạng. Qty product NULL nếu có bất kỳ dòng base_qty NULL; không rank quantity nhưng vẫn rank revenue. Unknown qty counts chỉ gồm sản phẩm đã khai báo.
- Sort metric DESC rồi productId ASC, lấy đúng limit; không có sort phụ hoặc mở rộng tie. Đơn vị cơ sở không cộng chéo sản phẩm.
- Revenue = declared + undeclared; declared = top + other, other gồm sản phẩm không đủ qty. Không có sale: các chuỗi tiền "0", counts 0, items []. Chỉ chưa khai báo: items [] nhưng paidCount > 0.
- Frontend dùng BigInt cho tiền/qty, định dạng vi-VN và hậu tố đ; không Number/parseInt cho các chuỗi này. Trường count giữ kiểu hiện có, không cộng paidCount items để làm summary.

Route UI `/bao-cao/ban-chay`; URL giữ from/to/metric/limit. Đổi metric/limit giữ draft ngày chưa submit; history thay URL thì draft đồng bộ. Preset bỏ draft/lỗi. Giữ nguyên fixture F1/K/Q/M/L và expected ở kế hoạch.
