using FoMart.Application.DTO;
using FoMart.Application.DTO.Inventory;
using FoMart.Application.Interfaces.Repositories;
using FoMart.Domain.Entities;
using FoMart.Domain.Enums;
using FoMart.Domain.Rules;
using Microsoft.EntityFrameworkCore;

namespace FoMart.Infrastructure.Repositories;

public sealed class TransferRepository(FoMartDbContext db) : RepositoryBase<Transfer>(db), ITransferRepository
{
    // Khóa theo yêu cầu kể cả khi chưa có dòng, giữ tới lúc giao dịch kết thúc.
    public async Task LockRequestAsync(Guid id, CancellationToken ct)
    {
        var key = "transfer:" + id.ToString("N");
        await DbContext.Database.ExecuteSqlInterpolatedAsync($"""
            DECLARE @result int;
            EXEC @result=sys.sp_getapplock @Resource={key}, @LockMode='Exclusive', @LockOwner='Transaction';
            IF @result < 0 THROW 51010,'Cannot lock transfer',1;
            """, ct);
    }

    public async Task<IReadOnlyList<Location>> LocationsAsync(bool hold, CancellationToken ct) =>
        await (hold ? DbContext.Locations.FromSqlRaw("SELECT * FROM catalog.locations WITH (HOLDLOCK)") : DbContext.Locations.AsQueryable())
            .AsNoTracking().OrderBy(l => l.Id).ToListAsync(ct);

    public async Task<IReadOnlyDictionary<int, bool>> TrackingAsync(int[] ids, CancellationToken ct) =>
        await DbContext.Products.Where(p => ids.Contains(p.Id)).ToDictionaryAsync(p => p.Id, p => p.TrackExpiry, ct);

    public async Task<PagedResult<TransferSuggestion>> SuggestionsAsync(int from, int destination, DateOnly today, TransferFilter filter, CancellationToken ct)
    {
        var products = await DbContext.ProductUnits.AsNoTracking()
            .Where(u => u.IsBase && u.IsActive && u.Product.MinShelfStock > 0 && u.Product.Status != ProductStatus.Inactive)
            .Select(u => new { u.Id, u.ProductId, Unit = u.Name, u.Product.Name, u.Product.MinShelfStock }).ToListAsync(ct);
        var rows = await DbContext.Stocks.AsNoTracking()
            .Where(s => (s.LocationId == from || s.LocationId == destination) && s.Qty != 0 && s.Lot.Product.MinShelfStock > 0)
            .Select(s => new { s.ProductId, s.LocationId, Lot = new LotStock(s.LotId, s.Lot.Kind, s.Lot.ExpiryDate, s.Lot.ReceivedAt, null, s.Qty) })
            .ToListAsync(ct);
        var stock = rows.ToLookup(x => (x.ProductId, x.LocationId), x => x.Lot);
        var all = products.Select(p =>
        {
            int source = TransferAllocator.Available(stock[(p.ProductId, from)], today);
            int shelf = TransferAllocator.Available(stock[(p.ProductId, destination)], today);
            return new TransferSuggestion(p.ProductId, p.Name, p.Id, p.Unit, source, shelf,
                p.MinShelfStock, Math.Min(source, p.MinShelfStock - shelf));
        }).Where(p => p.SuggestedQty > 0).OrderByDescending(p => p.MinShelfStock - p.ShelfQty).ThenBy(p => p.ProductId).ToList();
        return new(all.Skip((filter.Page - 1) * filter.PageSize).Take(filter.PageSize).ToList(), filter.Page, filter.PageSize, all.Count);
    }

    private static IQueryable<TransferResponse> View(IQueryable<Transfer> query) =>
        query.AsNoTracking().AsSplitQuery().Select(t => new TransferResponse(t.Id, t.Code, t.FromLocation.Name,
            t.ToLocation.Name, t.CreatedByNavigation.Name, t.CreatedAt, t.IsAuto, t.SaleId,
            t.Sale == null ? null : t.Sale.Code, t.Note, t.TransferLines.OrderBy(l => l.Id).Select(l =>
                new TransferProduct(l.ProductId, l.Product.Name, l.Product.ProductUnits.Where(u => u.IsBase).Select(u => u.Name).First(),
                    l.BaseQty, l.StockMoves.Where(m => m.DocType == DocType.TransferIn).OrderBy(m => m.Id)
                        .Select(m => new TransferLot(m.LotId, m.Lot.ExpiryDate, m.QtyChange)).ToList())).ToList()));

    public Task<TransferResponse?> DetailAsync(int id, CancellationToken ct) =>
        View(DbSet.Where(t => t.Id == id)).SingleOrDefaultAsync(ct);

    public async Task<PagedResult<TransferResponse>> ListAsync(TransferFilter filter, CancellationToken ct)
    {
        var query = DbSet.AsQueryable();
        if (filter.LocationId is int place) query = query.Where(t => t.FromLocationId == place || t.ToLocationId == place);
        if (filter.IsAuto is bool auto) query = query.Where(t => t.IsAuto == auto);
        var count = await query.CountAsync(ct);
        var rows = await View(query.OrderByDescending(t => t.CreatedAt).ThenByDescending(t => t.Id)
            .Skip((filter.Page - 1) * filter.PageSize).Take(filter.PageSize)).ToListAsync(ct);
        return new(rows, filter.Page, filter.PageSize, count);
    }
}
