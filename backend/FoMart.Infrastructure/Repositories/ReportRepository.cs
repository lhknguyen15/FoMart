using FoMart.Application.DTO.Report;
using FoMart.Application.Interfaces.Repositories;
using FoMart.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace FoMart.Infrastructure.Repositories;

public sealed class ReportRepository(FoMartDbContext dbContext) : RepositoryBase<Sale>(dbContext), IReportRepository
{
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
