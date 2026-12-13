using FoMart.Application.DTO;
using FoMart.Application.DTO.Purchasing;
using Microsoft.EntityFrameworkCore;

namespace FoMart.Infrastructure.Repositories;

public sealed partial class GoodsReceiptRepository
{
    // Chỉ trả đơn chốt đủ từng dòng. Đơn cũ có received_qty không khớp sổ nhập cần được đối chiếu riêng.
    public async Task<PagedResult<OpenOrder>> OpenOrdersAsync(int? supplierId, int page, CancellationToken ct)
    {
        const int size = 25;
        var query = DbContext.Database.SqlQuery<OpenOrder>($"""
            SELECT p.id AS Id,p.code AS Code,p.supplier_id AS SupplierId,h.supplier_name AS SupplierName,
                p.status AS Status,p.created_at AS CreatedAt,COUNT(*) AS LineCount
            FROM purchasing.purchase_orders p
            JOIN purchasing.purchase_order_snapshots h ON h.purchase_order_id=p.id
            JOIN catalog.suppliers s ON s.id=p.supplier_id AND s.is_active=1
            JOIN purchasing.purchase_order_lines l ON l.purchase_order_id=p.id
            LEFT JOIN purchasing.purchase_order_line_snapshots d ON d.purchase_order_line_id=l.id
            OUTER APPLY (
                SELECT COALESCE(SUM(CONVERT(bigint,rl.base_qty)),0) AS qty
                FROM purchasing.goods_receipts g JOIN purchasing.receipt_lines rl ON rl.receipt_id=g.id
                WHERE g.purchase_order_id=p.id AND g.status='completed' AND rl.product_id=l.product_id
            ) t
            WHERE p.status IN ('ordered','partial') AND ({supplierId} IS NULL OR p.supplier_id={supplierId})
            GROUP BY p.id,p.code,p.supplier_id,h.supplier_name,p.status,p.created_at
            HAVING COUNT(*)=COUNT(d.line_no) AND COUNT(*)=COUNT(DISTINCT l.product_id)
               AND SUM(IIF(t.qty/d.factor=l.received_qty,0,1))=0
               AND MAX(IIF(t.qty<CONVERT(bigint,l.qty)*d.factor,1,0))=1
               AND MAX(IIF(t.qty>0,1,0))=IIF(p.status='partial',1,0)
            """);
        int count = await query.CountAsync(ct);
        long skip = (page - 1L) * size;
        if (skip >= count) return new([], page, size, count);
        var rows = await query.OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.Id)
            .Skip((int)skip).Take(size).ToListAsync(ct);
        return new(rows.Select(x => x with { CreatedAt = DateTime.SpecifyKind(x.CreatedAt, DateTimeKind.Utc) }).ToList(), page, size, count);
    }

    public async Task LockOrderAsync(int orderId, CancellationToken ct)
    {
        await DbContext.Database.ExecuteSqlAsync($"""
            SELECT id FROM purchasing.purchase_orders WITH (UPDLOCK,HOLDLOCK) WHERE id={orderId}
            """, ct);
    }

    // Chạy sau SaveChanges trong cùng transaction, kể cả khi hủy chuyến cũ.
    public async Task UpdateProgressAsync(int orderId, string status, CancellationToken ct)
    {
        await DbContext.Database.ExecuteSqlAsync($"""
            UPDATE l SET received_qty=COALESCE(t.qty,0)/d.factor
            FROM purchasing.purchase_order_lines l
            JOIN purchasing.purchase_order_line_snapshots d ON d.purchase_order_line_id=l.id
            OUTER APPLY (
                SELECT SUM(CONVERT(bigint,rl.base_qty)) AS qty
                FROM purchasing.goods_receipts g JOIN purchasing.receipt_lines rl ON rl.receipt_id=g.id
                WHERE g.purchase_order_id=l.purchase_order_id AND g.status='completed' AND rl.product_id=l.product_id
            ) t
            WHERE l.purchase_order_id={orderId};
            UPDATE purchasing.purchase_orders SET status={status} WHERE id={orderId};
            """, ct);
    }
}
