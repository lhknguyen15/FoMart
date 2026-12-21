using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace FoMart.Application.DTO.Inventory;

public sealed record TransferItem
{
    [Range(1, int.MaxValue)] public int UnitId { get; init; }
    [Range(1, int.MaxValue), JsonNumberHandling(JsonNumberHandling.Strict)] public int Qty { get; init; }
}

public sealed record CreateTransferRequest
{
    public Guid RequestId { get; init; }
    [Range(1, int.MaxValue)] public int FromLocationId { get; init; }
    [Range(1, int.MaxValue)] public int ToLocationId { get; init; }
    [StringLength(500)] public string? Note { get; init => field = string.IsNullOrWhiteSpace(value) ? null : value.Trim(); }
    [Required, MinLength(1), MaxLength(200)] public IReadOnlyList<TransferItem> Lines { get; init; } = [];
}

public sealed record TransferFilter
{
    [Range(1, int.MaxValue)] public int? LocationId { get; init; }
    public bool? IsAuto { get; init; }
    [Range(1, 10000000)] public int Page { get; init; } = 1;
    [Range(1, 100)] public int PageSize { get; init; } = 25;
}

public sealed record TransferSuggestion(int ProductId, string ProductName, int UnitId, string UnitName,
    int AvailableQty, int ShelfQty, int MinShelfStock, int SuggestedQty);
public sealed record TransferLot(int LotId, DateOnly? ExpiryDate, int Qty);
public sealed record TransferProduct(int ProductId, string ProductName, string UnitName, int BaseQty, IReadOnlyList<TransferLot> Lots);
public sealed record TransferResponse(int Id, string Code, string FromLocation, string ToLocation,
    string CreatedBy, DateTime CreatedAt, bool IsAuto, Guid? SaleId, string? SaleCode, string? Note, IReadOnlyList<TransferProduct> Lines);
