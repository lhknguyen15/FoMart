using FoMart.Application.DTO;
using FoMart.Application.DTO.Report;
using FoMart.Application.Interfaces.UnitOfWork;
using FoMart.Domain.Rules;

namespace FoMart.Application.Services.Report;

// UC-10, SC-05: chỉ đọc; quyền chủ tiệm kiểm tra tại controller.
public sealed class ReportService(IUnitOfWork unitOfWork, TimeProvider timeProvider)
{
    // RR-D1…D5: cutoff một lần; điền đủ ngày, tỷ lệ từ tổng số nguyên chưa làm tròn.
    public async Task<HTTPResponseData<RecordingRateReportResponse?>> GetRecordingRateAsync(RecordingRateSearchRequest request,CancellationToken cancellationToken)
    {
        var now=timeProvider.GetUtcNow().UtcDateTime;
        var today=DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(now,VietnamTimeZone));
        if(request.From is not {} from || request.To is not {} to || from>to || to>today || to.DayNumber-from.DayNumber>=366)
            return HTTPResponse.Fail<RecordingRateReportResponse>(400,ReportResponseMessageDTO.InvalidRevenueRange);
        var start=TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue),VietnamTimeZone);
        var end=TimeZoneInfo.ConvertTimeToUtc(to.AddDays(1).ToDateTime(TimeOnly.MinValue),VietnamTimeZone);
        var rows=await unitOfWork.ReportRepository.GetRecordingRateAsync(start,end,now,cancellationToken);
        var dates=rows.Where(r=>r.Date.HasValue).ToDictionary(r=>r.Date!.Value);
        var days=Enumerable.Range(0,to.DayNumber-from.DayNumber+1).Select(i=>from.AddDays(i))
            .Select(d=>new RecordingRateDayResponse(d,RecordingRateTotals(dates.GetValueOrDefault(d)??new(d,"0","0",0,0,0,0,0,0)))).ToArray();
        var summary=rows.SingleOrDefault(r=>r.Date is null)??new(null,"0","0",0,0,0,0,0,0);
        return HTTPResponse.Success(new RecordingRateReportResponse(from,to,now,RecordingRateTotals(summary),days),"Đã tải tỷ lệ ghi nhận.");
    }
    private static RecordingRateTotalsResponse RecordingRateTotals(RecordingRateRow row)
    {
        var culture=System.Globalization.CultureInfo.InvariantCulture;
        var recorded=System.Numerics.BigInteger.Parse(row.RecordedRevenue,culture);
        var known=System.Numerics.BigInteger.Parse(row.KnownUnrecordedRevenue,culture);
        var total=recorded+known;var complete=row.UnpricedLineCount==0;
        int? rate=complete && total>0 ? (int)((recorded*20000+total)/(2*total)) : null;
        return new(row.RecordedRevenue,row.KnownUnrecordedRevenue,complete?row.KnownUnrecordedRevenue:null,
            complete?total.ToString(culture):null,rate,!complete?"missing_price":total.IsZero?"no_revenue":"available",complete,
            row.PaidCount,row.UnrecordedLineCount,row.CountDocumentCount,row.UnrecordedProductCount,row.UnpricedLineCount,row.UnpricedProductCount);
    }
    private static readonly string[] LossReasons = ["disposal:expired","disposal:broken","disposal:damaged","disposal:other","count:loss","count:unknown","count:other"];
    // LS-D1…D5: chỉ phần thiếu thực, không suy vốn lịch sử cân bằng lô, round sau tổng mỗi scope.
    public async Task<HTTPResponseData<LossReportResponse?>> GetLossAsync(LossSearchRequest request, CancellationToken cancellationToken)
    {
        var now=timeProvider.GetUtcNow().UtcDateTime;
        var today=DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(now,VietnamTimeZone));
        if(request.From is not {} from || request.To is not {} to || from>to || to>today || to.DayNumber-from.DayNumber>=366)
            return HTTPResponse.Fail<LossReportResponse>(400,ReportResponseMessageDTO.InvalidRevenueRange);
        if(request.GroupBy is not ("reason" or "product" or "location") || request.Page<1 || request.PageSize is not (25 or 50))
            return HTTPResponse.Fail<LossReportResponse>(400,ReportResponseMessageDTO.InvalidLossOptions);
        var start=TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue),VietnamTimeZone);
        var end=TimeZoneInfo.ConvertTimeToUtc(to.AddDays(1).ToDateTime(TimeOnly.MinValue),VietnamTimeZone);
        var rows=await unitOfWork.ReportRepository.GetLossAsync(start,end,now,cancellationToken);
        var summary=LossTotals(rows);
        var groups=rows.GroupBy(r=>request.GroupBy=="reason"?$"{r.Source}:{r.Reason}":request.GroupBy=="product"?$"product:{r.ProductId}":$"location:{r.LocationId}")
            .Select(g=>new { Key=g.Key, Rows=g.ToArray(), First=g.First() })
            .OrderBy(g=>request.GroupBy=="reason"?Array.IndexOf(LossReasons,g.Key):request.GroupBy=="product"?g.First.ProductId:g.First.LocationId).ToArray();
        var offset=((long)request.Page-1)*request.PageSize;
        var items=groups.Where((_,i)=>i>=offset && i<offset+request.PageSize).Select(g=>new LossItemResponse(g.Key,request.GroupBy,
            request.GroupBy=="reason"?null:request.GroupBy=="product"?g.First.ProductId:g.First.LocationId,
            request.GroupBy=="reason"?LossReasonName(g.Key):request.GroupBy=="product"?g.First.Name:g.First.LocationName,
            request.GroupBy=="reason"?g.First.Source:null,request.GroupBy=="reason"?g.First.Reason:null,
            request.GroupBy=="product"?IntegerString(g.Rows.Sum(r=>r.BaseQty)):null,
            request.GroupBy=="product"?IntegerString(g.Rows.Sum(r=>r.UnknownBaseQty)):null,
            request.GroupBy=="product"?g.First.BaseUnitName:null,LossTotals(g.Rows))).ToArray();
        var adjustment=MoneyRules.RoundDong(rows.Sum(r=>r.ExactKnownLoss))-groups.Sum(g=>MoneyRules.RoundDong(g.Rows.Sum(r=>r.ExactKnownLoss)));
        return HTTPResponse.Success(new LossReportResponse(from,to,now,request.GroupBy,request.Page,request.PageSize,groups.Length,
            (groups.Length+request.PageSize-1)/request.PageSize,summary,
            [new("disposal",LossTotals(rows.Where(r=>r.Source=="disposal"))),new("count",LossTotals(rows.Where(r=>r.Source=="count")))],
            DongString(adjustment),items),ReportResponseMessageDTO.LossLoaded);
    }
    private static LossTotalsResponse LossTotals(IEnumerable<LossRow> source)
    {
        var rows=source.ToArray();var unknown=rows.Sum(r=>r.UnknownCostLineCount);var unattributed=rows.Sum(r=>r.UnattributedLineCount);
        var known=DongString(MoneyRules.RoundDong(rows.Sum(r=>r.ExactKnownLoss)));
        return new(rows.Sum(r=>r.LineCount),rows.Select(r=>(r.Source,r.DocumentId)).Distinct().Count(),rows.Select(r=>r.ProductId).Distinct().Count(),
            unknown+unattributed,unknown,unattributed,unknown+unattributed==0,known,unknown+unattributed==0?known:null);
    }
    private static string LossReasonName(string key)=>key switch {
        "disposal:expired"=>"Xuất hủy – Hết hạn","disposal:broken"=>"Xuất hủy – Bể vỡ","disposal:damaged"=>"Xuất hủy – Hư hỏng",
        "disposal:other"=>"Xuất hủy – Khác","count:loss"=>"Kiểm kê – Thất thoát","count:unknown"=>"Kiểm kê – Không rõ",
        "count:other"=>"Kiểm kê – Điều chỉnh giảm khác",_=>key };
    // IV-D1…D5: làm tròn mỗi scope sau cộng; tính adjustment trước phân trang trên các nhóm aggregate.
    public async Task<HTTPResponseData<InventoryValueReportResponse?>> GetInventoryValueAsync(InventoryValueSearchRequest request, CancellationToken cancellationToken)
    {
        if (request.GroupBy is not ("product" or "location" or "category") || request.Page < 1 || request.PageSize is not (25 or 50))
            return HTTPResponse.Fail<InventoryValueReportResponse>(400, "Cách nhóm hoặc phân trang chưa hợp lệ.");
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var rows = await unitOfWork.ReportRepository.GetInventoryValueAsync(request.GroupBy, cancellationToken);
        var summary = rows.Single(r => r.IsSummary);
        var groups = rows.Where(r => !r.IsSummary).OrderBy(r => r.Id).ToArray();
        var offset = ((long)request.Page - 1) * request.PageSize;
        var items = groups.Where((_, index) => index >= offset && index < offset + request.PageSize)
            .Select(r => new InventoryValueItemResponse(r.Id is null ? "uncategorized" : request.GroupBy, r.Id,
                r.Name ?? "Chưa phân nhóm", r.BaseQty is { } qty ? IntegerString(qty) : null, r.BaseUnitName, InventoryValueTotals(r))).ToArray();
        var adjustment = MoneyRules.RoundDong(summary.ExactKnownValue) - groups.Sum(r => MoneyRules.RoundDong(r.ExactKnownValue));
        return HTTPResponse.Success(new InventoryValueReportResponse(DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(now, VietnamTimeZone)),
            now, request.GroupBy, request.Page, request.PageSize, groups.Length, (int)Math.Ceiling(groups.Length / (double)request.PageSize),
            InventoryValueTotals(summary), DongString(adjustment), items), "Đã tải giá trị tồn kho.");
    }
    private static string DongString(decimal value) => value.ToString("0", System.Globalization.CultureInfo.InvariantCulture);
    private static InventoryValueTotalsResponse InventoryValueTotals(InventoryValueRow row)
    {
        var known = DongString(MoneyRules.RoundDong(row.ExactKnownValue));
        return new(row.StockRowCount, row.ProductCount, row.UnknownStockRowCount, row.UnknownProductCount,
            row.NegativeStockRowCount, row.UnknownStockRowCount == 0, known, row.UnknownStockRowCount == 0 ? known : null);
    }
    // SM-D1…D5: ngày VN tại một thời điểm, tồn hiện tại và lịch sử paid còn hiệu lực.
    public async Task<HTTPResponseData<SlowMovingReportResponse?>> GetSlowMovingAsync(SlowMovingSearchRequest request, CancellationToken cancellationToken)
    {
        if (request.Days is < 1 or > 365 || request.Page < 1 || request.PageSize is not (25 or 50))
            return HTTPResponse.Fail<SlowMovingReportResponse>(400, ReportResponseMessageDTO.InvalidSlowMovingOptions);
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var date = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(now, VietnamTimeZone));
        var window = date.AddDays(1 - request.Days);
        var cutoff = TimeZoneInfo.ConvertTimeToUtc(window.ToDateTime(TimeOnly.MinValue), VietnamTimeZone);
        var rows = await unitOfWork.ReportRepository.GetSlowMovingAsync(now, cutoff, date, request.Page, request.PageSize, cancellationToken);
        var summary = rows[0];
        var items = rows.Where(r => r.ProductId.HasValue).Select(r => new SlowMovingItemResponse(r.ProductId!.Value,
            r.Name!, r.CategoryId, r.CategoryName, r.BaseUnitName!, IntegerString(r.BaseQty!.Value),
            r.LastPaidAt.HasValue ? DateTime.SpecifyKind(r.LastPaidAt.Value, DateTimeKind.Utc) : null, r.IdleDays, r.HasNegativeStock!.Value)).ToArray();
        return HTTPResponse.Success(new SlowMovingReportResponse(date, request.Days, window, now, request.Page, request.PageSize,
            summary.ProductCount, (int)(((long)summary.ProductCount + request.PageSize - 1) / request.PageSize),
            new SlowMovingSummaryResponse(summary.ProductCount, summary.NeverSoldProductCount, summary.NegativeStockProductCount), items), ReportResponseMessageDTO.SlowMovingLoaded);
    }
    // BS-D1…D5: cùng snapshot, số nguyên 64 bit xuất chuỗi chính xác cho frontend BigInt.
    public async Task<HTTPResponseData<BestSellersReportResponse?>> GetBestSellersAsync(BestSellersSearchRequest request, CancellationToken cancellationToken)
    {
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, VietnamTimeZone));
        if (request.From is not { } from || request.To is not { } to || from > to || to > today || to.DayNumber - from.DayNumber >= 366)
            return HTTPResponse.Fail<BestSellersReportResponse>(400, ReportResponseMessageDTO.InvalidRevenueRange);
        if (request.Metric is not ("quantity" or "revenue") || request.Limit is not (10 or 20 or 50))
            return HTTPResponse.Fail<BestSellersReportResponse>(400, ReportResponseMessageDTO.InvalidBestSellersOptions);
        var start = TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue), VietnamTimeZone);
        var end = TimeZoneInfo.ConvertTimeToUtc(to.AddDays(1).ToDateTime(TimeOnly.MinValue), VietnamTimeZone);
        var rows = await unitOfWork.ReportRepository.GetBestSellersAsync(start, end, cancellationToken);
        var declared = rows.Where(r => r.ProductId is not null).ToArray();
        var undeclared = rows.Where(r => r.ProductId is null).ToArray();
        var groups = declared.GroupBy(r => r.ProductId!.Value).Select(g => new
        {
            Id = g.Key, Row = g.First(), Qty = g.Sum(r => r.BaseQty), Revenue = g.Sum(r => r.Revenue),
            Missing = g.Sum(r => r.UnknownQuantityLineCount), Lines = g.Sum(r => r.LineCount), Paid = g.Select(r => r.SaleId).Distinct().Count()
        }).ToArray();
        var eligible = groups.Where(g => request.Metric == "revenue" || g.Missing == 0);
        var top = eligible.OrderByDescending(g => request.Metric == "quantity" ? g.Qty : g.Revenue).ThenBy(g => g.Id).Take(request.Limit).ToArray();
        var items = top.Select((g, i) => new BestSellerItemResponse(i + 1, g.Id, g.Row.ProductName!, g.Row.CategoryId,
            g.Row.CategoryName, g.Row.BaseUnitName!, g.Missing == 0 ? IntegerString(g.Qty) : null, IntegerString(g.Revenue), g.Paid, g.Lines, g.Missing)).ToArray();
        var declaredRevenue = declared.Sum(r => r.Revenue);
        var topRevenue = top.Sum(g => g.Revenue);
        var summary = new BestSellersSummaryResponse(IntegerString(rows.Sum(r => r.Revenue)), IntegerString(declaredRevenue),
            IntegerString(undeclared.Sum(r => r.Revenue)), IntegerString(topRevenue), IntegerString(declaredRevenue - topRevenue),
            rows.Select(r => r.SaleId).Distinct().Count(), rows.Sum(r => r.LineCount), groups.Length, undeclared.Sum(r => r.LineCount),
            undeclared.Select(r => r.SaleId).Distinct().Count(), declared.Sum(r => r.UnknownQuantityLineCount), groups.Count(g => g.Missing > 0));
        return HTTPResponse.Success(new BestSellersReportResponse(from, to, request.Metric, request.Limit, DateTime.UtcNow, summary, items), ReportResponseMessageDTO.BestSellersLoaded);
    }
    private static string IntegerString(long value) => value.ToString(System.Globalization.CultureInfo.InvariantCulture);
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
