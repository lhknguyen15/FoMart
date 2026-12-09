using FoMart.Application.DTO.Report;
using FoMart.Domain.Entities;

namespace FoMart.Application.Interfaces.Repositories;

public interface IReportRepository : IRepositoryBase<Sale>
{
    // Tổng tiệm và nhóm trong cùng statement snapshot, không nhân qua chứng từ.
    Task<IReadOnlyList<InventoryValueRow>> GetInventoryValueAsync(string groupBy, CancellationToken cancellationToken);
    // Tồn ròng, lần bán cuối, counts và trang từ một statement snapshot.
    Task<IReadOnlyList<SlowMovingRow>> GetSlowMovingAsync(DateTime nowUtc, DateTime cutoffUtc, DateOnly today, int page, int pageSize, CancellationToken cancellationToken);
    Task<IReadOnlyList<BestSellerRow>> GetBestSellersAsync(DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken);
    // Vốn snapshot theo hóa đơn/sản phẩm, không nhân dòng qua bảng lô.
    Task<IReadOnlyList<GrossProfitRow>> GetGrossProfitAsync(DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken);
    // Tổng hợp hóa đơn còn hiệu lực theo ngày Việt Nam, người lập và hình thức thanh toán.
    Task<IReadOnlyList<RevenueAggregateRow>> GetRevenueAsync(DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken);
    // Tổng hợp doanh thu ngày và công việc hiện tại bằng một snapshot SQL.
    Task<OverviewSnapshot> GetOverviewAsync(DateTime fromUtc, DateTime toUtc, DateOnly today, DateOnly expiryBefore, CancellationToken cancellationToken);
}
