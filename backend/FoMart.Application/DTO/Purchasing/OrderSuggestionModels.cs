namespace FoMart.Application.DTO.Purchasing;

public sealed record OrderSuggestionResponse(DateOnly From, DateOnly To, DateTime UpdatedAt,
    int CoverDays, int Page, int PageSize, int TotalCount, int SuggestedCount,
    IReadOnlyList<OrderSuggestionItem> Items);

public sealed record OrderSuggestionItem(int ProductId, string ProductName, int? SupplierId,
    string? SupplierName, string SupplierStatus, int MinStock, string Stock, bool NeedsCount,
    string? BaseUnitName, string SoldBaseQty, string DailyAverage, string? DaysLeft,
    int? UnitId, string? UnitName, int? Factor, string UnitSource, string? SuggestedQty, string Status);

// Dòng metadata vẫn có khi không còn sản phẩm trên trang.
public sealed record OrderSuggestionRow(int CoverDays, int TotalCount, int SuggestedCount,
    int? ProductId, string? ProductName, int? SupplierId, string? SupplierName, string? SupplierStatus,
    int? MinStock, string? Stock, bool? NeedsCount, string? BaseUnitName, string? SoldBaseQty,
    int? UnitId, string? UnitName, int? Factor, string? UnitSource);
