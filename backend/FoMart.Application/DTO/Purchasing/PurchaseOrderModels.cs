namespace FoMart.Application.DTO.Purchasing;

public sealed record CreatePurchaseOrderRequest(Guid RequestId, int SupplierId, string? Note,
    IReadOnlyList<PurchaseOrderInput>? Lines);
public sealed record PurchaseOrderInput(int ProductId, int UnitId, int Factor, int Qty);
public sealed record PurchaseOrderSummary(int Id, string Code, int SupplierId, string SupplierName,
    string Status, DateTime CreatedAt, int LineCount);
public sealed record PurchaseOrderDetail(int Id, string Code, int SupplierId, string SupplierName,
    string Status, DateTime CreatedAt, int LineCount, int CreatedBy, string? Note,
    bool HasSnapshot, string? Message, IReadOnlyList<PurchaseOrderItem> Lines, string? ReceivingBlockedReason);
public sealed record PurchaseOrderItem(int Id, int LineNo, int ProductId, string ProductName,
    int UnitId, string UnitName, string? BaseUnitName, int Factor, int Qty, long BaseQty, int ReceivedQty, long? ReceivedBaseQty, long? RemainderBaseQty);

public sealed record OrderCatalogRow(int LineNo, string? ProductName, string? ProductStatus,
    int? UnitProductId, bool? UnitActive, int? Factor, string? UnitName, string? BaseUnitName);

public sealed record OrderReadRow(int Id, string Code, int SupplierId, string SupplierName, string Status,
    DateTime CreatedAt, int CreatedBy, string? Note, bool HasSnapshot, int? LineId, int? LineNo,
    int? ProductId, string? ProductName, int? UnitId, string? UnitName, string? BaseUnitName,
    int? Factor, int? Qty, int? ReceivedQty, long ReceivedBaseQty, byte[] OrderVersion, bool SupplierActive);
