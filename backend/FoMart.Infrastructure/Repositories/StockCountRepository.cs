using FoMart.Application.DTO;
using FoMart.Application.DTO.Inventory;
using FoMart.Application.Interfaces.Repositories;
using FoMart.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace FoMart.Infrastructure.Repositories;

public sealed class StockCountRepository(FoMartDbContext dbContext)
    : RepositoryBase<StockCount>(dbContext), IStockCountRepository
{
    // Không sửa snapshot cũ; unique FK và transaction bảo vệ retry/rollback.
    public async Task AddLossSnapshotAsync(int lineId, long qty, long unknownQty, decimal knownCost, CancellationToken cancellationToken)
    {
        if (DbContext.Database.CurrentTransaction is null) throw new InvalidOperationException("Loss snapshot requires a count transaction.");
        await DbContext.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT inventory.count_loss_snapshots(count_line_id,base_qty,known_base_qty,unknown_base_qty,known_cost)
            VALUES({lineId},{qty},{qty-unknownQty},{unknownQty},{knownCost})
            """, cancellationToken);
    }
    // Phiếu mới nhất trước, không lộ số hệ thống.
    public async Task<PagedResult<StockCountListItemResponse>> SearchAsync(StockCountSearchRequest request, CancellationToken cancellationToken)
    {
        var query = DbContext.StockCounts.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(request.Status)) query = query.Where(c => c.Status == request.Status);
        var total = await query.CountAsync(cancellationToken);
        var items = await query.OrderByDescending(c => c.Id).Skip((request.Page - 1) * request.PageSize).Take(request.PageSize)
            .Select(c => new StockCountListItemResponse(c.Id, c.Code, c.ScopeType, c.Status,
                c.Location != null ? c.Location.Name : null, c.Category != null ? c.Category.Name : null,
                c.CountLines.Count, c.CountLines.Count(l => l.CountedQty != null), c.CreatedByNavigation.Name, c.CreatedAt))
            .ToListAsync(cancellationToken);
        return new(items, request.Page, request.PageSize, total);
    }

    // UPDLOCK giữ tới hết transaction, mọi thao tác ghi phiếu đều đi qua đây.
    public async Task LockAsync(int id, CancellationToken cancellationToken)
    {
        if (DbContext.Database.CurrentTransaction is null) throw new InvalidOperationException("Count lock requires a transaction.");
        await DbContext.Database.SqlQuery<int>($"SELECT id AS [Value] FROM inventory.stock_counts WITH (UPDLOCK, ROWLOCK) WHERE id = {id}")
            .ToListAsync(cancellationToken);
    }

    // Tải dòng, sản phẩm, đơn vị và người lập/duyệt.
    public Task<StockCount?> GetWithLinesAsync(int id, CancellationToken cancellationToken) => DbContext.StockCounts
        .Include(c => c.CountLines).ThenInclude(l => l.Product).ThenInclude(p => p.ProductUnits)
        .Include(c => c.CountLines).ThenInclude(l => l.Location)
        .Include(c => c.CreatedByNavigation).Include(c => c.ApprovedByNavigation)
        .AsSplitQuery().SingleOrDefaultAsync(c => c.Id == id, cancellationToken);

    // Không loại sản phẩm ngừng bán còn tồn; vẫn phải kiểm được hàng cũ.
    public async Task<IReadOnlyList<int>> GetProductIdsAsync(CreateStockCountRequest request, int intervalDays, CancellationToken cancellationToken)
    {
        var query = DbContext.Products.AsNoTracking();
        if (request.CategoryId is { } category) query = query.Where(p => p.CategoryId == category);
        if (request.ScopeType == "suggested")
        {
            var before = DateTime.UtcNow.AddDays(-intervalDays);
            query = query.Where(p => p.NeedsCount || p.LastCountedAt == null || p.LastCountedAt < before);
        }
        return await query.OrderBy(p => p.Id).Select(p => p.Id).ToListAsync(cancellationToken);
    }

    // Các phép tổng được đọc khi sản phẩm đã khóa, không dùng mốc thời gian DATETIME2 làm ranh giới.
    public async Task<IReadOnlyList<StockCountSnapshot>> SnapshotAsync(IReadOnlyList<int> productIds, int? locationId, CancellationToken cancellationToken)
    {
        var locations = DbContext.Locations.AsNoTracking().Where(l => l.IsActive);
        if (locationId is { } id) locations = locations.Where(l => l.Id == id);
        return await (from product in DbContext.Products.AsNoTracking().Where(p => productIds.Contains(p.Id))
                      from location in locations
                      select new StockCountSnapshot(product.Id, location.Id,
                          DbContext.Stocks.Where(s => s.ProductId == product.Id && s.LocationId == location.Id).Sum(s => (int?)s.Qty) ?? 0))
            .ToListAsync(cancellationToken);
    }

    // Tổng gồm cả lô âm và lô tạm.
    public async Task<int> GetQtyAsync(int productId, int locationId, CancellationToken cancellationToken) =>
        await DbContext.Stocks.Where(s => s.ProductId == productId && s.LocationId == locationId)
            .SumAsync(s => (int?)s.Qty, cancellationToken) ?? 0;

    // Gọi khi đã khóa sản phẩm, tránh hai lần tạo snapshot đồng thời.
    public Task<bool> HasOpenLineAsync(int productId, int locationId, int? exceptCountId, CancellationToken cancellationToken) =>
        DbContext.CountLines.AnyAsync(l => l.ProductId == productId && l.LocationId == locationId
            && (exceptCountId == null || l.CountId != exceptCountId)
            && (l.Count.Status == "counting" || l.Count.Status == "submitted"), cancellationToken);

    // Kiểm chồng phạm vi khi đã giữ khóa sản phẩm.
    public Task<bool> HasOpenScopeAsync(IReadOnlyList<int> productIds, int? locationId, CancellationToken cancellationToken) =>
        DbContext.CountLines.AnyAsync(l => productIds.Contains(l.ProductId) && (locationId == null || l.LocationId == locationId)
            && (l.Count.Status == "counting" || l.Count.Status == "submitted"), cancellationToken);

    // Bỏ lô tạm không có giá vốn.
    public Task<decimal?> GetLatestCostAsync(int productId, CancellationToken cancellationToken) =>
        DbContext.Lots.AsNoTracking().Where(l => l.ProductId == productId && l.UnitCost != null)
            .OrderByDescending(l => l.ReceivedAt).ThenByDescending(l => l.Id).Select(l => l.UnitCost).FirstOrDefaultAsync(cancellationToken);

    // Sau khi đã ghi sổ và trigger chạy, giữ cờ khi bất kỳ vị trí nào vẫn âm.
    public async Task MarkCountedAsync(IReadOnlyList<int> productIds, DateTime now, CancellationToken cancellationToken)
    {
        foreach (var id in productIds.Distinct())
        {
            var negative = await DbContext.Stocks.Where(s => s.ProductId == id).GroupBy(s => s.LocationId)
                .AnyAsync(g => g.Sum(s => s.Qty) < 0, cancellationToken);
            await DbContext.Products.Where(p => p.Id == id).ExecuteUpdateAsync(s => s
                .SetProperty(p => p.LastCountedAt, now).SetProperty(p => p.NeedsCount, negative), cancellationToken);
        }
    }
}
