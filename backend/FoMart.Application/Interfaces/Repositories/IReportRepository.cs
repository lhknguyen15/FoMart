using FoMart.Application.DTO.Report;
using FoMart.Domain.Entities;

namespace FoMart.Application.Interfaces.Repositories;

public interface IReportRepository : IRepositoryBase<Sale>
{
    // Tổng hợp doanh thu ngày và công việc hiện tại bằng một snapshot SQL.
    Task<OverviewSnapshot> GetOverviewAsync(DateTime fromUtc, DateTime toUtc, DateOnly today, DateOnly expiryBefore, CancellationToken cancellationToken);
}
