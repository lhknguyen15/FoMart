using FoMart.Application.DTO.Report;
using FoMart.Domain.Entities;

namespace FoMart.Application.Interfaces.Repositories;

public interface IReportRepository : IRepositoryBase<Sale>
{
    Task<IReadOnlyList<BestSellerRow>> GetBestSellersAsync(DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken);
    // Vốn snapshot theo hóa đơn/sản phẩm, không nhân dòng qua bảng lô.
    Task<IReadOnlyList<GrossProfitRow>> GetGrossProfitAsync(DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken);
    // Tổng hợp hóa đơn còn hiệu lực theo ngày Việt Nam, người lập và hình thức thanh toán.
    Task<IReadOnlyList<RevenueAggregateRow>> GetRevenueAsync(DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken);
    // Tổng hợp doanh thu ngày và công việc hiện tại bằng một snapshot SQL.
    Task<OverviewSnapshot> GetOverviewAsync(DateTime fromUtc, DateTime toUtc, DateOnly today, DateOnly expiryBefore, CancellationToken cancellationToken);
}
