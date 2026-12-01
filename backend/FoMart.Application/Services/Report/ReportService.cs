using FoMart.Application.DTO;
using FoMart.Application.DTO.Report;
using FoMart.Application.Interfaces.UnitOfWork;

namespace FoMart.Application.Services.Report;

// UC-10, SC-05: chỉ đọc; quyền chủ tiệm kiểm tra tại controller.
public sealed class ReportService(IUnitOfWork unitOfWork)
{
    private static readonly TimeZoneInfo VietnamTimeZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");

    // SC-14: cộng các nhóm SQL trong cùng snapshot; ngày không bán vẫn có một dòng 0.
    public async Task<HTTPResponseData<RevenueReportResponse?>> GetRevenueAsync(RevenueSearchRequest request, CancellationToken cancellationToken)
    {
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, VietnamTimeZone));
        if (request.From is not { } from || request.To is not { } to || from > to || to > today || to.DayNumber - from.DayNumber >= 366)
            return HTTPResponse.Fail<RevenueReportResponse>(400, ReportResponseMessageDTO.InvalidRevenueRange);

        var fromUtc = TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue), VietnamTimeZone);
        var toUtc = TimeZoneInfo.ConvertTimeToUtc(to.AddDays(1).ToDateTime(TimeOnly.MinValue), VietnamTimeZone);
        var rows = await unitOfWork.ReportRepository.GetRevenueAsync(fromUtc, toUtc, cancellationToken);
        var byDay = rows.ToLookup(row => row.Date);
        var days = Enumerable.Range(0, to.DayNumber - from.DayNumber + 1)
            .Select(offset => from.AddDays(offset))
            .Select(date => new RevenueDayResponse(date, SumRevenue(byDay[date]))).ToArray();
        var employees = rows.GroupBy(row => new { row.UserId, row.UserName })
            .Select(group => new RevenueEmployeeResponse(group.Key.UserId, group.Key.UserName, SumRevenue(group)))
            .OrderByDescending(employee => employee.Totals.Revenue).ThenBy(employee => employee.UserId).ToArray();
        return HTTPResponse.Success(new RevenueReportResponse(from, to, DateTime.UtcNow, SumRevenue(rows), days, employees), ReportResponseMessageDTO.RevenueLoaded);
    }

    private static RevenueTotalsResponse SumRevenue(IEnumerable<RevenueAggregateRow> source)
    {
        var rows = source.ToArray();
        return new(rows.Sum(row => row.Revenue), rows.Sum(row => row.PaidCount),
            rows.Where(row => row.PaymentMethod == "cash").Sum(row => row.Revenue),
            rows.Where(row => row.PaymentMethod == "cash").Sum(row => row.PaidCount),
            rows.Where(row => row.PaymentMethod == "transfer").Sum(row => row.Revenue),
            rows.Where(row => row.PaymentMethod == "transfer").Sum(row => row.PaidCount));
    }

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
