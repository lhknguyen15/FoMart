using FoMart.Application.DTO.Purchasing;
using FoMart.Application.Interfaces.Repositories;
using FoMart.Domain.Entities;
using FoMart.Domain.Rules;
using Microsoft.EntityFrameworkCore;

namespace FoMart.Infrastructure.Repositories;

public sealed class OrderSuggestionRepository(FoMartDbContext dbContext)
    : RepositoryBase<PurchaseOrder>(dbContext), IOrderSuggestionRepository
{
    public async Task<IReadOnlyList<OrderSuggestionRow>> ReadAsync(DateTime startUtc, DateTime nowUtc,
        long offset, int pageSize, CancellationToken cancellationToken)
    {
        // Một statement RCSI. Dòng đầu chỉ mang tổng nếu offset vượt số sản phẩm.
        return await DbContext.Database.SqlQuery<OrderSuggestionRow>($"""
            WITH Config AS (
                SELECT TOP (1) CAST(reorder_cover_days AS int) AS CoverDays FROM core.stores ORDER BY id
            ), Balances AS (
                SELECT product_id, SUM(CAST(qty AS bigint)) AS Stock
                FROM inventory.stock GROUP BY product_id
            ), SalesQty AS (
                SELECT l.product_id, SUM(CAST(l.base_qty AS decimal(28,0))) AS Sold
                FROM sales.sales s JOIN sales.sale_lines l ON l.sale_id=s.id
                WHERE s.status='paid' AND s.paid_at >= {startUtc} AND s.paid_at <= {nowUtc}
                  AND l.product_id IS NOT NULL
                GROUP BY l.product_id
            ), Candidates AS (
                SELECT p.id AS ProductId, p.name AS ProductName, p.min_stock AS MinStock,
                    p.needs_count AS NeedsCount, ISNULL(b.Stock,0) AS Stock, ISNULL(q.Sold,0) AS Sold,
                    s.id AS SupplierId, s.name AS SupplierName,
                    CASE WHEN s.id IS NOT NULL THEN 'active' WHEN p.default_supplier_id IS NULL
                         THEN 'missing' ELSE 'inactive' END AS SupplierStatus,
                    u.name AS BaseUnitName,
                    CASE WHEN u.is_active=1 THEN COALESCE(d.id,u.id) END AS UnitId,
                    CASE WHEN u.is_active=1 THEN COALESCE(d.name,u.name) END AS UnitName,
                    CASE WHEN u.is_active=1 THEN COALESCE(d.factor,u.factor) END AS Factor,
                    CASE WHEN ISNULL(u.is_active,0)=0 THEN 'missing'
                         WHEN d.id IS NULL THEN 'base' ELSE 'default' END AS UnitSource
                FROM catalog.products p
                LEFT JOIN Balances b ON b.product_id=p.id
                LEFT JOIN SalesQty q ON q.product_id=p.id
                LEFT JOIN catalog.suppliers s ON s.id=p.default_supplier_id AND s.is_active=1
                LEFT JOIN catalog.product_units u ON u.product_id=p.id AND u.is_base=1
                LEFT JOIN catalog.product_units d ON d.product_id=p.id AND d.is_default_purchase=1 AND d.is_active=1
                WHERE p.status='active' AND p.min_stock>0 AND ISNULL(b.Stock,0)<p.min_stock
            ), Ranked AS (
                SELECT a.*, c.CoverDays, COUNT(a.ProductId) OVER() AS TotalCount,
                    SUM(CASE WHEN a.Factor IS NOT NULL AND a.Sold*c.CoverDays >
                        CAST(a.Stock AS decimal(28,0))*{OrderSuggestionRules.WindowDays} THEN 1 ELSE 0 END)
                        OVER() AS SuggestedCount,
                    ROW_NUMBER() OVER(ORDER BY CASE WHEN SupplierId IS NULL THEN 1 ELSE 0 END,
                        SupplierName,SupplierId,ProductName,ProductId) AS rn
                FROM Config c LEFT JOIN Candidates a ON 1=1
            )
            SELECT CoverDays,TotalCount,SuggestedCount,
                CASE WHEN rn>{offset} THEN ProductId END AS ProductId,ProductName,SupplierId,SupplierName,
                SupplierStatus,MinStock,CONVERT(varchar(40),Stock) AS Stock,NeedsCount,BaseUnitName,
                CONVERT(varchar(40),Sold) AS SoldBaseQty,UnitId,UnitName,Factor,UnitSource
            FROM Ranked
            WHERE (rn>{offset} AND rn<={offset+pageSize}) OR (rn=1 AND TotalCount<={offset})
            ORDER BY rn
            -- Lập kế hoạch theo dữ liệu hiện tại khi danh mục và số dòng bán tăng nhanh.
            OPTION (RECOMPILE)
            """).ToListAsync(cancellationToken);
    }
}
