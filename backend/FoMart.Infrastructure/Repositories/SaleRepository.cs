using FoMart.Application.DTO;
using FoMart.Application.DTO.Sales;
using FoMart.Application.Interfaces.Repositories;
using FoMart.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace FoMart.Infrastructure.Repositories;

public sealed class SaleRepository(FoMartDbContext dbContext)
    : RepositoryBase<Sale>(dbContext), ISaleRepository
{
    public async Task<IReadOnlyList<SaleSeller>> SellersAsync(CancellationToken ct) =>
        await DbContext.Users.AsNoTracking()
            .Where(user => DbContext.Sales.Any(sale => sale.CreatedBy == user.Id))
            .OrderBy(user => user.Name).ThenBy(user => user.Id)
            .Select(user => new SaleSeller(user.Id, user.Name)).ToListAsync(ct);

    // Khóa theo từng UUID, kể cả khi chưa có dòng để UPDLOCK. Tự nhả khi kết thúc transaction.
    public async Task LockCreationAsync(Guid id, CancellationToken ct)
    {
        var resource = "sales.create." + id.ToString("D");
        await DbContext.Database.ExecuteSqlInterpolatedAsync($"""
            DECLARE @result int;
            EXEC @result = sys.sp_getapplock @Resource={resource}, @LockMode='Exclusive',
                @LockOwner='Transaction', @LockTimeout=10000;
            IF @result < 0 THROW 51017, 'Could not acquire sale creation lock', 1;
            """, ct);
    }

    public async Task<bool> WasCatalogPriceAsync(int unitId, long price, DateTime soldAt, CancellationToken ct)
    {
        // A valid snapshot can be up to 24 hours older than the sale.
        var start = soldAt.AddDays(-1);
        var changes = DbContext.PriceHistories.Where(h => h.UnitId == unitId && h.ChangedAt >= start);
        if (await changes.AnyAsync(h => h.ChangedAt <= soldAt && h.NewPrice == price, ct)) return true;
        return await changes.OrderBy(h => h.ChangedAt).ThenBy(h => h.Id)
            .Select(h => h.OldPrice).FirstOrDefaultAsync(ct) == price;
    }

    public Task RecordApprovalAsync(Guid saleId, int ownerId, string reason, CancellationToken ct) =>
        DbContext.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT sales.offline_approvals (sale_id, approved_by, reason)
            VALUES ({saleId}, {ownerId}, {reason})
            """, ct);

    public Task<List<OfflineUnit>> OfflineUnitsAsync(CancellationToken ct) =>
        DbContext.ProductUnits.AsNoTracking()
            .Where(u => u.IsActive && u.Product.Status != FoMart.Domain.Enums.ProductStatus.Inactive)
            .OrderBy(u => u.Id)
            .Select(u => new OfflineUnit(u.ProductId, u.Product.Name, u.Product.TrackExpiry,
                u.Id, u.Name, u.Factor, u.SalePrice, u.Barcode, u.IsBase ? u.Product.QuickButtonOrder : null))
            .ToListAsync(ct);

    // Tìm hóa đơn, mới nhất trước (theo seq, khóa cụm tăng dần).
    public async Task<PagedResult<SaleListItemResponse>> SearchAsync(
        SaleSearchRequest request, DateTime? fromUtc, DateTime? toUtc, CancellationToken cancellationToken = default)
    {
        var query = DbContext.Sales.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.Keyword))
        {
            var keyword = request.Keyword.Trim();
            query = query.Where(s => s.Code.Contains(keyword));
        }
        if (!string.IsNullOrWhiteSpace(request.Status))
            query = query.Where(s => s.Status == request.Status);
        if (!string.IsNullOrWhiteSpace(request.PaymentMethod))
            query = query.Where(s => s.PaymentMethod == request.PaymentMethod);
        if (request.CreatedBy is { } createdBy)
            query = query.Where(s => s.CreatedBy == createdBy);
        if (fromUtc is { } from)
            query = query.Where(s => s.CreatedAt >= from);
        if (toUtc is { } to)
            query = query.Where(s => s.CreatedAt < to);

        var total = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(s => s.Seq)
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(s => new SaleListItemResponse(
                s.Id, s.Code, s.Status, s.PaymentMethod, s.Total, s.SaleLines.Count,
                s.CreatedByNavigation.Name, s.CreatedAt, s.PaidAt))
            .ToListAsync(cancellationToken);

        return new PagedResult<SaleListItemResponse>(items, request.Page, request.PageSize, total);
    }

    // Hóa đơn được theo dõi kèm dòng, vị trí, người bán, người hủy.
    public Task<Sale?> GetWithLinesAsync(Guid saleId, CancellationToken cancellationToken = default) =>
        (DbContext.Database.CurrentTransaction is null ? DbContext.Sales.AsQueryable() :
            DbContext.Sales.FromSqlInterpolated($"SELECT * FROM sales.sales WITH (UPDLOCK, ROWLOCK) WHERE id={saleId}"))
            .Include(s => s.SaleLines)
            .Include(s => s.Location)
            .Include(s => s.CreatedByNavigation)
            .Include(s => s.CancelledByNavigation)
            .AsSplitQuery()
            .SingleOrDefaultAsync(s => s.Id == saleId, cancellationToken);
}
