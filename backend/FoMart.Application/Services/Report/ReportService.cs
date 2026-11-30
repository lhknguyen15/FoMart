using FoMart.Application.DTO;
using FoMart.Application.DTO.Report;
using FoMart.Application.Interfaces.UnitOfWork;

namespace FoMart.Application.Services.Report;

// UC-10, SC-05: chỉ đọc; quyền chủ tiệm kiểm tra tại controller.
public sealed class ReportService(IUnitOfWork unitOfWork)
{
    private static readonly TimeZoneInfo VietnamTimeZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");

    // Hôm nay = [00:00, 00:00 hôm sau) giờ Việt Nam, quy đổi sang UTC để lọc paid_at.
    public async Task<HTTPResponseData<OverviewResponse?>> GetOverviewAsync(CancellationToken cancellationToken)
    {
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, VietnamTimeZone));
        var fromUtc = TimeZoneInfo.ConvertTimeToUtc(today.ToDateTime(TimeOnly.MinValue), VietnamTimeZone);
        var toUtc = TimeZoneInfo.ConvertTimeToUtc(today.AddDays(1).ToDateTime(TimeOnly.MinValue), VietnamTimeZone);
        var settings = await unitOfWork.StoreRepository.GetSettingsAsync(cancellationToken);
        var warnDays = settings?.ExpiryWarnDays ?? 7;
        var snapshot = await unitOfWork.ReportRepository.GetOverviewAsync(fromUtc, toUtc, today, today.AddDays(warnDays), cancellationToken);
        var response = new OverviewResponse(today, DateTime.UtcNow,
            new(snapshot.Revenue, snapshot.PaidCount, snapshot.CashRevenue, snapshot.CashCount,
                snapshot.TransferRevenue, snapshot.TransferCount, snapshot.CancelledCount, snapshot.PendingCount),
            new(snapshot.LowStockProducts, snapshot.NegativeStockProducts, snapshot.NeedsCountProducts,
                snapshot.ExpiredLots, snapshot.NearExpiryLots, warnDays, snapshot.PendingDisposals, snapshot.PendingStockCounts));
        return HTTPResponse.Success(response, ReportResponseMessageDTO.OverviewLoaded);
    }
}
