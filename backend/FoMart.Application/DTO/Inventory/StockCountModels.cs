using System.ComponentModel.DataAnnotations;

namespace FoMart.Application.DTO.Inventory;

public sealed record StockCountSearchRequest
{
    public string? Status { get; init; }
    [Range(1, int.MaxValue)] public int Page { get; init; } = 1;
    [Range(1, 100)] public int PageSize { get; init; } = 20;
}

public sealed record CreateStockCountRequest
{
    [Required] public string ScopeType { get; init; } = "location";
    [Range(1, int.MaxValue)] public int? LocationId { get; init; }
    [Range(1, int.MaxValue)] public int? CategoryId { get; init; }
    [StringLength(500)] public string? Note { get; init; }
}

public sealed record StockCountLineRequest
{
    [Range(1, int.MaxValue)] public int ProductId { get; init; }
    [Range(1, int.MaxValue)] public int LocationId { get; init; }
    [Range(0, 1_000_000_000)] public int? CountedQty { get; init; }
    [StringLength(300)] public string? Note { get; init; }
}

public sealed record SubmitStockCountRequest
{
    // true: dòng chưa đếm được bỏ qua, vẫn giữ NULL; false: từ chối và yêu cầu đếm hoặc chọn bỏ qua.
    public bool SkipUncounted { get; init; }
}

public sealed record StockCountDecisionRequest
{
    [Required, MaxLength(10000)] public IReadOnlyList<StockCountLineDecision> Lines { get; init; } = [];
}

public sealed record StockCountLineDecision
{
    [Range(1, int.MaxValue)] public int LineId { get; init; }
    [StringLength(20)] public string? Reason { get; init; }
    [Range(typeof(decimal), "0", "9999999999.9999")] public decimal? AdjustUnitCost { get; init; }
    public DateOnly? AdjustExpiryDate { get; init; }
}

public sealed record StockCountListItemResponse(int Id, string Code, string ScopeType, string Status,
    string? LocationName, string? CategoryName, int LineCount, int CountedLines, string CreatedByName, DateTime CreatedAt);

public sealed record StockCountResponse(int Id, string Code, string ScopeType, int? LocationId, int? CategoryId, string Status, string? Note,
    int CreatedBy, string CreatedByName, DateTime CreatedAt, DateTime? SubmittedAt, DateTime? ApprovedAt,
    string? ApprovedByName, IReadOnlyList<StockCountLineResponse> Lines);

// Đang đếm: mọi vai trò đều không nhận systemQty/movesDuring/diff. Sau gửi: chỉ chủ tiệm nhận.
public sealed record StockCountLineResponse(int Id, int ProductId, string ProductName, string BaseUnitName,
    bool TrackExpiry, int LocationId, string LocationName, int? CountedQty, string? Note,
    int? SystemQty, int? MovesDuring, int? Diff, string? Reason, decimal? AdjustUnitCost, DateOnly? AdjustExpiryDate,
    IReadOnlyList<StockCountUnitResponse> Units);

public sealed record StockCountUnitResponse(int Id, string Name, int Factor);

// Nội bộ snapshot tồn cho mỗi sản phẩm × vị trí; không trả ra API.
public sealed record StockCountSnapshot(int ProductId, int LocationId, int Qty);
