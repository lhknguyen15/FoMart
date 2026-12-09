using FoMart.Application.DTO.Report;
using FoMart.Application.Interfaces.Repositories;
using FoMart.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace FoMart.Infrastructure.Repositories;

public sealed class ReportRepository(FoMartDbContext dbContext) : RepositoryBase<Sale>(dbContext), IReportRepository
{
    // Tổng tiệm và nhóm cùng statement READ_COMMITTED_SNAPSHOT; aggregate vô hướng giữ cả tập rỗng.
    public async Task<IReadOnlyList<InventoryValueRow>> GetInventoryValueAsync(string groupBy, CancellationToken cancellationToken)
    {
        return await DbContext.Database.SqlQuery<InventoryValueRow>($"""
            WITH Position AS (
                SELECT s.product_id,s.qty,l.unit_cost,
                  CASE {groupBy} WHEN 'product' THEN p.id WHEN 'location' THEN s.location_id ELSE p.category_id END AS GroupId,
                  CASE {groupBy} WHEN 'product' THEN p.name WHEN 'location' THEN loc.name ELSE c.name END AS GroupName,
                  CASE WHEN {groupBy}='product' THEN u.name END AS UnitName
                FROM inventory.stock s JOIN inventory.lots l ON l.id=s.lot_id
                JOIN catalog.products p ON p.id=s.product_id
                JOIN catalog.product_units u ON u.product_id=p.id AND u.is_base=1
                JOIN catalog.locations loc ON loc.id=s.location_id
                LEFT JOIN catalog.categories c ON c.id=p.category_id
                WHERE s.qty<>0
            )
            SELECT CAST(0 AS BIT) AS IsSummary,GroupId AS Id,GroupName AS Name,UnitName AS BaseUnitName,
              CASE WHEN {groupBy}='product' THEN SUM(CAST(qty AS BIGINT)) END AS BaseQty,
              COUNT(*) AS StockRowCount,COUNT(DISTINCT product_id) AS ProductCount,
              COALESCE(SUM(CASE WHEN unit_cost IS NULL THEN 1 ELSE 0 END),0) AS UnknownStockRowCount,
              COUNT(DISTINCT CASE WHEN unit_cost IS NULL THEN product_id END) AS UnknownProductCount,
              COALESCE(SUM(CASE WHEN qty<0 THEN 1 ELSE 0 END),0) AS NegativeStockRowCount,
              COALESCE(SUM(qty*unit_cost),0) AS ExactKnownValue
            FROM Position GROUP BY GroupId,GroupName,UnitName
            UNION ALL
            SELECT CAST(1 AS BIT),NULL,NULL,NULL,CAST(NULL AS BIGINT),COUNT(*),COUNT(DISTINCT product_id),
              COALESCE(SUM(CASE WHEN unit_cost IS NULL THEN 1 ELSE 0 END),0),
              COUNT(DISTINCT CASE WHEN unit_cost IS NULL THEN product_id END),
              COALESCE(SUM(CASE WHEN qty<0 THEN 1 ELSE 0 END),0),COALESCE(SUM(qty*unit_cost),0)
            FROM Position
            """).ToListAsync(cancellationToken);
    }
    // Aggregate độc lập trước join; counts và trang cùng statement dưới READ_COMMITTED_SNAPSHOT.
    public async Task<IReadOnlyList<SlowMovingRow>> GetSlowMovingAsync(DateTime nowUtc, DateTime cutoffUtc, DateOnly today, int page, int pageSize, CancellationToken cancellationToken)
    {
        var offset = ((long)page - 1) * pageSize;
        return await DbContext.Database.SqlQuery<SlowMovingRow>($"""
            WITH StockTotals AS (
                SELECT product_id,SUM(CAST(qty AS BIGINT)) AS BaseQty,
                    CAST(MAX(CASE WHEN qty<0 THEN 1 ELSE 0 END) AS BIT) AS HasNegativeStock
                FROM inventory.stock GROUP BY product_id
            ), LastSales AS (
                SELECT l.product_id,MAX(s.paid_at) AS LastPaidAt
                FROM sales.sales s JOIN sales.sale_lines l ON l.sale_id=s.id
                WHERE s.status='paid' AND s.paid_at<={nowUtc} AND l.product_id IS NOT NULL
                GROUP BY l.product_id
            ), Eligible AS (
                SELECT p.id AS ProductId,p.name AS Name,p.category_id AS CategoryId,c.name AS CategoryName,
                    u.name AS BaseUnitName,st.BaseQty,ls.LastPaidAt,
                    DATEDIFF(DAY,CAST(DATEADD(HOUR,7,ls.LastPaidAt) AS DATE),{today}) AS IdleDays,st.HasNegativeStock
                FROM StockTotals st JOIN catalog.products p ON p.id=st.product_id
                JOIN catalog.product_units u ON u.product_id=p.id AND u.is_base=1
                LEFT JOIN catalog.categories c ON c.id=p.category_id LEFT JOIN LastSales ls ON ls.product_id=p.id
                WHERE st.BaseQty>0 AND (ls.LastPaidAt IS NULL OR ls.LastPaidAt<{cutoffUtc})
            ), Numbered AS (
                SELECT *,ROW_NUMBER() OVER(ORDER BY CASE WHEN LastPaidAt IS NULL THEN 0 ELSE 1 END,
                    CAST(DATEADD(HOUR,7,LastPaidAt) AS DATE),ProductId) AS RowNumber FROM Eligible
            ), Summary AS (
                SELECT COUNT(*) AS ProductCount,
                    COALESCE(SUM(CASE WHEN LastPaidAt IS NULL THEN 1 ELSE 0 END),0) AS NeverSoldProductCount,
                    COALESCE(SUM(CASE WHEN HasNegativeStock=1 THEN 1 ELSE 0 END),0) AS NegativeStockProductCount FROM Eligible
            )
            SELECT s.ProductCount,s.NeverSoldProductCount,s.NegativeStockProductCount,
                n.ProductId,n.Name,n.CategoryId,n.CategoryName,n.BaseUnitName,n.BaseQty,n.LastPaidAt,n.IdleDays,n.HasNegativeStock
            FROM Summary s LEFT JOIN Numbered n ON n.RowNumber>{offset} AND n.RowNumber<={offset + pageSize}
            ORDER BY n.RowNumber
            """).ToListAsync(cancellationToken);
    }
    // Lấy cùng snapshot hóa đơn/sản phẩm, giữ số lượng lúc bán và tránh nhân dòng theo lô.
    public async Task<IReadOnlyList<BestSellerRow>> GetBestSellersAsync(DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken)
    {
        return await DbContext.Database.SqlQuery<BestSellerRow>($"""
            SELECT s.id AS SaleId,l.product_id AS ProductId,p.name AS ProductName,
                p.category_id AS CategoryId,c.name AS CategoryName,u.name AS BaseUnitName,
                COALESCE(SUM(CAST(l.base_qty AS BIGINT)),0) AS BaseQty,SUM(l.line_total) AS Revenue,
                COUNT(*) AS LineCount,SUM(CASE WHEN l.base_qty IS NULL THEN 1 ELSE 0 END) AS UnknownQuantityLineCount
            FROM sales.sales s JOIN sales.sale_lines l ON l.sale_id=s.id
            LEFT JOIN catalog.products p ON p.id=l.product_id
            LEFT JOIN catalog.categories c ON c.id=p.category_id
            LEFT JOIN catalog.product_units u ON u.product_id=p.id AND u.is_base=1
            WHERE s.status='paid' AND s.paid_at >= {fromUtc} AND s.paid_at < {toUtc}
            GROUP BY s.id,l.product_id,p.name,p.category_id,c.name,u.name
            """).ToListAsync(cancellationToken);
    }
    // Một statement snapshot; giữ ID hóa đơn để đếm distinct ở mọi phạm vi.
    public async Task<IReadOnlyList<GrossProfitRow>> GetGrossProfitAsync(DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken)
    {
        return await DbContext.Database.SqlQuery<GrossProfitRow>($"""
            SELECT s.id AS SaleId, l.product_id AS ProductId, p.name AS ProductName,
                p.category_id AS CategoryId, c.name AS CategoryName,
                SUM(l.line_total) AS Revenue, COUNT(*) AS LineCount,
                SUM(CASE WHEN l.cost_total IS NULL THEN 1 ELSE 0 END) AS UnknownLineCount,
                SUM(CASE WHEN l.cost_total IS NOT NULL THEN l.line_total ELSE CAST(0 AS BIGINT) END) AS KnownRevenue,
                SUM(CASE WHEN l.cost_total IS NULL THEN l.line_total ELSE CAST(0 AS BIGINT) END) AS UnknownRevenue,
                COALESCE(SUM(l.cost_total),0) AS ExactCost
            FROM sales.sales s
            JOIN sales.sale_lines l ON l.sale_id=s.id
            LEFT JOIN catalog.products p ON p.id=l.product_id
            LEFT JOIN catalog.categories c ON c.id=p.category_id
            WHERE s.status='paid' AND s.paid_at >= {fromUtc} AND s.paid_at < {toUtc}
            GROUP BY s.id,l.product_id,p.name,p.category_id,c.name
            """).ToListAsync(cancellationToken);
    }

    // Một statement, lọc paid_at trước rồi nhóm; Việt Nam dùng UTC+7, không đổi giờ mùa hè.
    public async Task<IReadOnlyList<RevenueAggregateRow>> GetRevenueAsync(DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken)
    {
        return await DbContext.Database.SqlQuery<RevenueAggregateRow>($"""
            SELECT CAST(DATEADD(HOUR, 7, s.paid_at) AS DATE) AS Date,
                s.created_by AS UserId, u.name AS UserName, s.payment_method AS PaymentMethod,
                SUM(s.total) AS Revenue, COUNT(*) AS PaidCount
            FROM sales.sales s
            JOIN auth.users u ON u.id = s.created_by
            WHERE s.status = 'paid' AND s.paid_at >= {fromUtc} AND s.paid_at < {toUtc}
            GROUP BY CAST(DATEADD(HOUR, 7, s.paid_at) AS DATE), s.created_by, u.name, s.payment_method
            """).ToListAsync(cancellationToken);
    }

    // Một câu SQL trên READ_COMMITTED_SNAPSHOT để các tổng không đọc lệch thời điểm giữa nhiều truy vấn.
    public async Task<OverviewSnapshot> GetOverviewAsync(DateTime fromUtc, DateTime toUtc, DateOnly today, DateOnly expiryBefore, CancellationToken cancellationToken)
    {
        var rows = await DbContext.Database.SqlQuery<OverviewSnapshot>($"""
            WITH DailySales AS (
                SELECT total, payment_method, status
                FROM sales.sales
                WHERE paid_at >= {fromUtc} AND paid_at < {toUtc}
            ), ProductTotals AS (
                SELECT p.id, p.min_stock, p.status, p.needs_count, COALESCE(SUM(CAST(s.qty AS BIGINT)), 0) AS qty
                FROM catalog.products p
                LEFT JOIN inventory.stock s ON s.product_id = p.id
                GROUP BY p.id, p.min_stock, p.status, p.needs_count
            ), ExpiryLots AS (
                SELECT l.expiry_date
                FROM inventory.stock s JOIN inventory.lots l ON l.id = s.lot_id
                WHERE s.qty > 0 AND l.expiry_date < {expiryBefore}
            )
            SELECT
                (SELECT COALESCE(SUM(total), 0) FROM DailySales WHERE status = 'paid') AS Revenue,
                (SELECT COUNT(*) FROM DailySales WHERE status = 'paid') AS PaidCount,
                (SELECT COALESCE(SUM(total), 0) FROM DailySales WHERE status = 'paid' AND payment_method = 'cash') AS CashRevenue,
                (SELECT COUNT(*) FROM DailySales WHERE status = 'paid' AND payment_method = 'cash') AS CashCount,
                (SELECT COALESCE(SUM(total), 0) FROM DailySales WHERE status = 'paid' AND payment_method = 'transfer') AS TransferRevenue,
                (SELECT COUNT(*) FROM DailySales WHERE status = 'paid' AND payment_method = 'transfer') AS TransferCount,
                (SELECT COUNT(*) FROM DailySales WHERE status = 'cancelled') AS CancelledCount,
                (SELECT COUNT(*) FROM sales.sales WHERE status = 'pending_payment') AS PendingCount,
                (SELECT COUNT(*) FROM ProductTotals WHERE min_stock > 0 AND qty < min_stock) AS LowStockProducts,
                (SELECT COUNT(*) FROM ProductTotals WHERE qty < 0) AS NegativeStockProducts,
                (SELECT COUNT(*) FROM ProductTotals WHERE needs_count = 1) AS NeedsCountProducts,
                (SELECT COUNT(*) FROM ExpiryLots WHERE expiry_date < {today}) AS ExpiredLots,
                (SELECT COUNT(*) FROM ExpiryLots WHERE expiry_date >= {today}) AS NearExpiryLots,
                (SELECT COUNT(*) FROM inventory.disposals WHERE status = 'pending') AS PendingDisposals,
                (SELECT COUNT(*) FROM inventory.stock_counts WHERE status = 'submitted') AS PendingStockCounts
            """).ToListAsync(cancellationToken);
        return rows.Single();
    }
}
