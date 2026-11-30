namespace FoMart.Application.DTO.Report;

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
