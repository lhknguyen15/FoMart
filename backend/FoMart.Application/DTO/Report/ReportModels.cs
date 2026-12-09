using System.ComponentModel.DataAnnotations;

namespace FoMart.Application.DTO.Report;

public sealed record RecordingRateSearchRequest
{
    [Required] public DateOnly? From { get; init; }
    [Required] public DateOnly? To { get; init; }
}
public sealed record RecordingRateTotalsResponse(string RecordedRevenue,string KnownUnrecordedRevenue,
    string? UnrecordedRevenue,string? EstimatedTotalRevenue,int? RecordingRateBasisPoints,string RateStatus,
    bool IsComplete,int PaidCount,int UnrecordedLineCount,int CountDocumentCount,int UnrecordedProductCount,
    int UnpricedLineCount,int UnpricedProductCount);
public sealed record RecordingRateDayResponse(DateOnly Date,RecordingRateTotalsResponse Totals);
public sealed record RecordingRateReportResponse(DateOnly From,DateOnly To,DateTime UpdatedAt,
    RecordingRateTotalsResponse Summary,IReadOnlyList<RecordingRateDayResponse> Days);
// Tiền aggregate DECIMAL(38,0) đi qua chuỗi để không bị giới hạn .NET decimal.
public sealed record RecordingRateRow(DateOnly? Date,string RecordedRevenue,string KnownUnrecordedRevenue,
    int PaidCount,int UnrecordedLineCount,int CountDocumentCount,int UnrecordedProductCount,int UnpricedLineCount,int UnpricedProductCount);

public sealed record LossSearchRequest
{
    [Required] public DateOnly? From { get; init; }
    [Required] public DateOnly? To { get; init; }
    [Required] public string GroupBy { get; init; } = "reason";
    [Range(1,int.MaxValue)] public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 25;
}
public sealed record LossTotalsResponse(int LineCount,int DocumentCount,int ProductCount,int UnknownLineCount,
    int UnknownCostLineCount,int UnattributedLineCount,bool IsComplete,string KnownLoss,string? Loss);
public sealed record LossSourceResponse(string Source,LossTotalsResponse Totals);
public sealed record LossItemResponse(string Key,string Kind,int? Id,string Name,string? Source,string? Reason,
    string? BaseQty,string? UnknownBaseQty,string? BaseUnitName,LossTotalsResponse Totals);
public sealed record LossReportResponse(DateOnly From,DateOnly To,DateTime UpdatedAt,string GroupBy,int Page,int PageSize,
    int TotalCount,int TotalPages,LossTotalsResponse Summary,IReadOnlyList<LossSourceResponse> SourceBreakdown,
    string KnownLossAdjustment,IReadOnlyList<LossItemResponse> Items);
// Aggregate theo chứng từ/product/location/reason trong một statement, không tải từng move.
public sealed record LossRow(string Source,int DocumentId,int ProductId,string Name,string BaseUnitName,
    int LocationId,string LocationName,string Reason,long BaseQty,long UnknownBaseQty,int LineCount,
    int UnknownCostLineCount,int UnattributedLineCount,decimal ExactKnownLoss);

public sealed record InventoryValueSearchRequest
{
    [Required(AllowEmptyStrings = false)] public string GroupBy { get; init; } = "product";
    [Range(1, int.MaxValue)] public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 25;
}
public sealed record InventoryValueTotalsResponse(int StockRowCount, int ProductCount, int UnknownStockRowCount,
    int UnknownProductCount, int NegativeStockRowCount, bool IsComplete, string KnownValue, string? Value);
public sealed record InventoryValueItemResponse(string Kind, int? Id, string Name, string? BaseQty,
    string? BaseUnitName, InventoryValueTotalsResponse Totals);
public sealed record InventoryValueReportResponse(DateOnly Date, DateTime UpdatedAt, string GroupBy, int Page,
    int PageSize, int TotalCount, int TotalPages, InventoryValueTotalsResponse Summary, string KnownValueAdjustment,
    IReadOnlyList<InventoryValueItemResponse> Items);
// Chỉ tải các scope đã aggregate, không tải từng dòng stock hoặc lịch sử chứng từ.
public sealed record InventoryValueRow(bool IsSummary, int? Id, string? Name, string? BaseUnitName, long? BaseQty,
    int StockRowCount, int ProductCount, int UnknownStockRowCount, int UnknownProductCount, int NegativeStockRowCount,
    decimal ExactKnownValue);

public sealed record SlowMovingSearchRequest
{
    [Range(1, 365)] public int Days { get; init; } = 30;
    [Range(1, int.MaxValue)] public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 25;
}
public sealed record SlowMovingSummaryResponse(int ProductCount, int NeverSoldProductCount, int NegativeStockProductCount);
public sealed record SlowMovingItemResponse(int ProductId, string Name, int? CategoryId, string? CategoryName,
    string BaseUnitName, string BaseQty, DateTime? LastPaidAt, int? IdleDays, bool HasNegativeStock);
public sealed record SlowMovingReportResponse(DateOnly Date, int Days, DateOnly WindowFrom, DateTime UpdatedAt,
    int Page, int PageSize, int TotalCount, int TotalPages, SlowMovingSummaryResponse Summary, IReadOnlyList<SlowMovingItemResponse> Items);
// LEFT JOIN summary với trang giữ counts ngay cả khi trang rỗng/vượt cuối.
public sealed record SlowMovingRow(int ProductCount, int NeverSoldProductCount, int NegativeStockProductCount,
    int? ProductId, string? Name, int? CategoryId, string? CategoryName, string? BaseUnitName,
    long? BaseQty, DateTime? LastPaidAt, int? IdleDays, bool? HasNegativeStock);

public sealed record BestSellersSearchRequest
{
    public DateOnly? From { get; init; }
    public DateOnly? To { get; init; }
    public string Metric { get; init; } = "quantity";
    public int Limit { get; init; } = 10;
}
public sealed record BestSellersSummaryResponse(string Revenue, string DeclaredRevenue, string UndeclaredRevenue,
    string TopRevenue, string OtherRevenue, int PaidCount, int LineCount, int ProductCount,
    int UndeclaredLineCount, int UndeclaredPaidCount, int UnknownQuantityLineCount, int UnknownQuantityProductCount);
public sealed record BestSellerItemResponse(int Rank, int ProductId, string Name, int? CategoryId, string? CategoryName,
    string BaseUnitName, string? BaseQty, string Revenue, int PaidCount, int LineCount, int UnknownQuantityLineCount);
public sealed record BestSellersReportResponse(DateOnly From, DateOnly To, string Metric, int Limit, DateTime UpdatedAt,
    BestSellersSummaryResponse Summary, IReadOnlyList<BestSellerItemResponse> Items);
public sealed record BestSellerRow(Guid SaleId, int? ProductId, string? ProductName, int? CategoryId, string? CategoryName,
    string? BaseUnitName, long BaseQty, long Revenue, int LineCount, int UnknownQuantityLineCount);

// UC-10, SC-05: ngày thanh toán theo giờ Việt Nam; công việc là trạng thái hiện tại.
public sealed record OverviewResponse(DateOnly Date, DateTime UpdatedAt, OverviewSalesResponse Sales, OverviewAttentionResponse Attention);

public sealed record OverviewSalesResponse(long Revenue, int PaidCount, long CashRevenue, int CashCount,
    long TransferRevenue, int TransferCount, int CancelledCount, int PendingCount);

public sealed record OverviewAttentionResponse(int LowStockProducts, int NegativeStockProducts, int NeedsCountProducts,
    int ExpiredLots, int NearExpiryLots, int ExpiryWarnDays, int PendingDisposals, int PendingStockCounts);

// Projection nội bộ từ một câu SQL, không tải hóa đơn hoặc sổ kho về bộ nhớ để cộng.
public sealed record OverviewSnapshot
{
    public long Revenue { get; init; }
    public int PaidCount { get; init; }
    public long CashRevenue { get; init; }
    public int CashCount { get; init; }
    public long TransferRevenue { get; init; }
    public int TransferCount { get; init; }
    public int CancelledCount { get; init; }
    public int PendingCount { get; init; }
    public int LowStockProducts { get; init; }
    public int NegativeStockProducts { get; init; }
    public int NeedsCountProducts { get; init; }
    public int ExpiredLots { get; init; }
    public int NearExpiryLots { get; init; }
    public int PendingDisposals { get; init; }
    public int PendingStockCounts { get; init; }
}

// SC-14: hai đầu khoảng ngày đều bao gồm, tối đa 366 ngày theo giờ Việt Nam.
public sealed record RevenueSearchRequest
{
    [Required]
    public DateOnly? From { get; init; }

    [Required]
    public DateOnly? To { get; init; }
}

public sealed record RevenueTotalsResponse(long Revenue, int PaidCount, long CashRevenue, int CashCount,
    long TransferRevenue, int TransferCount);

public sealed record RevenueDayResponse(DateOnly Date, RevenueTotalsResponse Totals);
public sealed record RevenueEmployeeResponse(int UserId, string UserName, RevenueTotalsResponse Totals);
public sealed record RevenueReportResponse(DateOnly From, DateOnly To, DateTime UpdatedAt,
    RevenueTotalsResponse Summary, IReadOnlyList<RevenueDayResponse> Days, IReadOnlyList<RevenueEmployeeResponse> Employees);

// SQL đã nhóm theo ngày nhận tiền, người lập hóa đơn và phương thức; không tải từng hóa đơn.
public sealed record RevenueAggregateRow(DateOnly Date, int UserId, string UserName, string PaymentMethod, long Revenue, int PaidCount);

// UC-10: NULL là chưa xác định đầy đủ; các trường Known chỉ tính dòng có vốn snapshot.
public sealed record GrossProfitTotalsResponse(long Revenue, int PaidCount, int LineCount, long KnownRevenue,
    long UnknownRevenue, int UnknownLineCount, bool IsComplete, long KnownCost, long KnownProfit, long? Cost, long? Profit);
public sealed record GrossProfitGroupResponse(string Kind, int? Id, string Name, GrossProfitTotalsResponse Totals);
public sealed record GrossProfitAdjustmentResponse(long Cost, long Profit);
public sealed record GrossProfitReportResponse(DateOnly From, DateOnly To, DateTime UpdatedAt, GrossProfitTotalsResponse Summary,
    IReadOnlyList<GrossProfitGroupResponse> Products, IReadOnlyList<GrossProfitGroupResponse> Categories,
    GrossProfitAdjustmentResponse ProductAdjustment, GrossProfitAdjustmentResponse CategoryAdjustment);
public sealed record GrossProfitRow(Guid SaleId, int? ProductId, string? ProductName, int? CategoryId, string? CategoryName,
    long Revenue, int LineCount, int UnknownLineCount, long KnownRevenue, long UnknownRevenue, decimal ExactCost);
