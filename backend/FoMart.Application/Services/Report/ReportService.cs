using FoMart.Application.DTO;
using FoMart.Application.DTO.Report;
using FoMart.Application.Interfaces.UnitOfWork;
using FoMart.Domain.Rules;

namespace FoMart.Application.Services.Report;

// UC-10, SC-05: chỉ đọc; quyền chủ tiệm kiểm tra tại controller.
public sealed class ReportService(IUnitOfWork unitOfWork)
{
    private static readonly TimeZoneInfo VietnamTimeZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");

    // Hợp đồng đã khóa trước code: chỉ làm tròn sau cộng, giữ thiếu vốn và adjustment từng cách nhóm.
    public async Task<HTTPResponseData<GrossProfitReportResponse?>> GetGrossProfitAsync(RevenueSearchRequest request, CancellationToken cancellationToken)
    {
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, VietnamTimeZone));
        if (request.From is not { } from || request.To is not { } to || from > to || to > today || to.DayNumber-from.DayNumber >= 366)
            return HTTPResponse.Fail<GrossProfitReportResponse>(400, ReportResponseMessageDTO.InvalidRevenueRange);
        var start = TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue), VietnamTimeZone);
        var end = TimeZoneInfo.ConvertTimeToUtc(to.AddDays(1).ToDateTime(TimeOnly.MinValue), VietnamTimeZone);
        var rows = await unitOfWork.ReportRepository.GetGrossProfitAsync(start, end, cancellationToken);
        var summary = SumGrossProfit(rows);
        var products = SortGrossGroups(rows.GroupBy(r => r.ProductId)
            .Select(g => new GrossProfitGroupResponse(g.Key is null ? "undeclared" : "product", g.Key,
                g.Key is null ? "Hàng chưa khai báo" : g.First().ProductName!, SumGrossProfit(g))));
        var categories = SortGrossGroups(rows.GroupBy(r => new { Kind = r.ProductId is null ? "undeclared" : r.CategoryId is null ? "uncategorized" : "category", Id = r.ProductId is null ? null : r.CategoryId })
            .Select(g => new GrossProfitGroupResponse(g.Key.Kind, g.Key.Id,
                g.Key.Kind == "undeclared" ? "Hàng chưa khai báo" : g.Key.Kind == "uncategorized" ? "Chưa phân nhóm" : g.First().CategoryName!, SumGrossProfit(g))));
        var result = new GrossProfitReportResponse(from,to,DateTime.UtcNow,summary,products,categories,
            new(summary.KnownCost-products.Sum(g=>g.Totals.KnownCost),summary.KnownProfit-products.Sum(g=>g.Totals.KnownProfit)),
            new(summary.KnownCost-categories.Sum(g=>g.Totals.KnownCost),summary.KnownProfit-categories.Sum(g=>g.Totals.KnownProfit)));
        return HTTPResponse.Success(result, ReportResponseMessageDTO.GrossProfitLoaded);
    }

    private static GrossProfitGroupResponse[] SortGrossGroups(IEnumerable<GrossProfitGroupResponse> groups) => groups
        .OrderByDescending(g=>g.Totals.Revenue).ThenBy(g=>g.Kind,StringComparer.Ordinal).ThenBy(g=>g.Id).ToArray();

    private static GrossProfitTotalsResponse SumGrossProfit(IEnumerable<GrossProfitRow> source)
    {
        var rows=source.ToArray();
        var knownRevenue=rows.Sum(r=>r.KnownRevenue);
        var cost=MoneyRules.ToDong(rows.Sum(r=>r.ExactCost));
        var profit=knownRevenue-cost;
        var missing=rows.Sum(r=>r.UnknownLineCount);
        return new(rows.Sum(r=>r.Revenue),rows.Select(r=>r.SaleId).Distinct().Count(),rows.Sum(r=>r.LineCount),
            knownRevenue,rows.Sum(r=>r.UnknownRevenue),missing,missing==0,cost,profit,missing==0?cost:null,missing==0?profit:null);
    }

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
