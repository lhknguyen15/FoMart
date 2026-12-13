using System.Text.Json;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Purchasing;
using FoMart.Application.Interfaces.Repositories;
using FoMart.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace FoMart.Infrastructure.Repositories;

public sealed class PurchaseOrderRepository(FoMartDbContext dbContext)
    : RepositoryBase<PurchaseOrder>(dbContext), IPurchaseOrderRepository
{
    private sealed record ListRow(int Total, int? Id, string? Code, int? SupplierId,
        string? SupplierName, string? Status, DateTime? CreatedAt, int? LineCount);

    public async Task<PagedResult<PurchaseOrderSummary>> SearchAsync(int page, int? supplierId, string? status, CancellationToken ct)
    {
        const int size = 25;
        var offset = (page - 1L) * size;
        var rows = await DbContext.Database.SqlQuery<ListRow>($"""
            WITH Ranked AS (
                SELECT p.id, ROW_NUMBER() OVER(ORDER BY p.created_at DESC,p.id DESC) AS rn
                FROM purchasing.purchase_orders p
                WHERE ({supplierId} IS NULL OR p.supplier_id={supplierId})
                  AND ({status} IS NULL OR p.status={status})
            )
            SELECT t.Total,p.id AS Id,p.code AS Code,p.supplier_id AS SupplierId,
                COALESCE(s.supplier_name,n.name) AS SupplierName,p.status AS Status,p.created_at AS CreatedAt,
                (SELECT COUNT(*) FROM purchasing.purchase_order_lines l WHERE l.purchase_order_id=p.id) AS LineCount
            FROM (SELECT COUNT(*) AS Total FROM Ranked) t
            LEFT JOIN Ranked r ON r.rn>{offset} AND r.rn<={offset+size}
            LEFT JOIN purchasing.purchase_orders p ON p.id=r.id
            LEFT JOIN purchasing.purchase_order_snapshots s ON s.purchase_order_id=p.id
            LEFT JOIN catalog.suppliers n ON n.id=p.supplier_id
            ORDER BY r.rn
            """).ToListAsync(ct);
        var items = rows.Where(r => r.Id.HasValue).Select(r => new PurchaseOrderSummary(
            r.Id!.Value, r.Code!, r.SupplierId!.Value, r.SupplierName!, r.Status!,
            DateTime.SpecifyKind(r.CreatedAt!.Value, DateTimeKind.Utc), r.LineCount!.Value)).ToArray();
        return new(items, page, size, rows[0].Total);
    }

    public async Task<IReadOnlyList<OrderReadRow>> ReadAsync(int? id, Guid? requestId, CancellationToken ct) =>
        await DbContext.Database.SqlQuery<OrderReadRow>($"""
            SELECT p.id AS Id,p.code AS Code,p.supplier_id AS SupplierId,COALESCE(h.supplier_name,s.name) AS SupplierName,
                p.status AS Status,p.created_at AS CreatedAt,p.created_by AS CreatedBy,p.note AS Note,
                CAST(IIF(h.request_id IS NULL,0,1) AS bit) AS HasSnapshot,
                l.id AS LineId,d.line_no AS [LineNo],l.product_id AS ProductId,COALESCE(d.product_name,a.name) AS ProductName,
                l.unit_id AS UnitId,COALESCE(d.unit_name,u.name) AS UnitName,COALESCE(d.base_unit_name,b.name) AS BaseUnitName,
                COALESCE(d.factor,u.factor) AS Factor,l.qty AS Qty,l.received_qty AS ReceivedQty,
                s.is_active AS SupplierActive, p.row_version AS OrderVersion, COALESCE(t.received,CAST(0 AS bigint)) AS ReceivedBaseQty
            FROM purchasing.purchase_orders p JOIN catalog.suppliers s ON s.id=p.supplier_id
            LEFT JOIN purchasing.purchase_order_snapshots h ON h.purchase_order_id=p.id
            LEFT JOIN purchasing.purchase_order_lines l ON l.purchase_order_id=p.id
            LEFT JOIN purchasing.purchase_order_line_snapshots d ON d.purchase_order_line_id=l.id
            LEFT JOIN catalog.products a ON a.id=l.product_id
            LEFT JOIN catalog.product_units u ON u.id=l.unit_id
            LEFT JOIN catalog.product_units b ON b.product_id=l.product_id AND b.is_base=1
            OUTER APPLY (
                SELECT SUM(CAST(rl.base_qty AS bigint)) received
                FROM purchasing.goods_receipts gr JOIN purchasing.receipt_lines rl ON gr.id=rl.receipt_id
                WHERE gr.purchase_order_id=p.id AND gr.status='completed' AND rl.product_id=l.product_id
            ) t
            WHERE p.id={id} OR h.request_id={requestId}
            ORDER BY d.line_no,l.id
            """).ToListAsync(ct);

    // Chỉ tuần tự hóa các lần xác nhận cùng UUID. SQL Server nhả khóa khi commit/rollback.
    public async Task LockRequestAsync(Guid requestId, CancellationToken ct)
    {
        var key = $"FoMart:purchase-order:{requestId:N}";
        await DbContext.Database.ExecuteSqlAsync($"""
            DECLARE @result int;
            EXEC @result=sys.sp_getapplock @Resource={key},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
            IF @result<0 THROW 50003, 'Purchase order request busy', 1;
            """, ct);
    }

    public Task<Supplier?> LockSupplierAsync(int id, CancellationToken ct) =>
        DbContext.Set<Supplier>().FromSql($"SELECT * FROM catalog.suppliers WITH (HOLDLOCK) WHERE id={id}")
            .AsNoTracking().SingleOrDefaultAsync(ct);

    public async Task<IReadOnlyList<OrderCatalogRow>> LockCatalogAsync(IReadOnlyList<PurchaseOrderInput> lines, CancellationToken ct)
    {
        var json = JsonSerializer.Serialize(lines);
        return await DbContext.Database.SqlQuery<OrderCatalogRow>($"""
            SELECT CAST(j.[key] AS int)+1 AS [LineNo],p.name AS ProductName,p.status AS ProductStatus,
                u.product_id AS UnitProductId,u.is_active AS UnitActive,u.factor AS Factor,u.name AS UnitName,b.name AS BaseUnitName
            FROM OPENJSON({json}) j
            LEFT JOIN catalog.products p WITH (HOLDLOCK) ON p.id=CAST(JSON_VALUE(j.value,'$.ProductId') AS int)
            LEFT JOIN catalog.product_units u WITH (HOLDLOCK) ON u.id=CAST(JSON_VALUE(j.value,'$.UnitId') AS int)
            LEFT JOIN catalog.product_units b WITH (HOLDLOCK) ON b.product_id=p.id AND b.is_base=1 AND b.is_active=1
            ORDER BY [LineNo]
            """).ToListAsync(ct);
    }

    public async Task SaveSnapshotAsync(int id, Guid requestId, string supplier, IReadOnlyList<PurchaseOrderLine> lines,
        IReadOnlyList<OrderCatalogRow> catalog, CancellationToken ct)
    {
        var json = JsonSerializer.Serialize(catalog.Select((r,i) => new
        {
            lines[i].Id, r.LineNo, r.ProductName, r.UnitName, r.BaseUnitName, r.Factor
        }));
        await DbContext.Database.ExecuteSqlAsync($"""
            INSERT purchasing.purchase_order_snapshots(purchase_order_id,request_id,supplier_name)
            VALUES({id},{requestId},{supplier});
            INSERT purchasing.purchase_order_line_snapshots
                (purchase_order_id,purchase_order_line_id,line_no,product_name,unit_name,base_unit_name,factor)
            SELECT {id},Id,[LineNo],ProductName,UnitName,BaseUnitName,Factor
            FROM OPENJSON({json}) WITH (Id int,[LineNo] int,ProductName nvarchar(200),
                UnitName nvarchar(30),BaseUnitName nvarchar(30),Factor int);
            """, ct);
    }
}
