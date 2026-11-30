namespace FoMart.Domain.Enums;

// Trạng thái trùng CK_stock_counts_status.
public static class StockCountStatus
{
    public const string Counting = "counting";
    public const string Submitted = "submitted";
    public const string Approved = "approved";
    public const string Cancelled = "cancelled";
    public static readonly IReadOnlyList<string> All = [Counting, Submitted, Approved, Cancelled];
}
