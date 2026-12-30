using System.ComponentModel.DataAnnotations;

namespace FoMart.Application.DTO.Sales;

public sealed record OpenShiftRequest(Guid Id);
public sealed record CloseShiftRequest(Guid CloseId, [Required] string Version, [StringLength(300)] string? Reason);
public sealed record ShiftBill(Guid ShiftId, Guid Id, string Code, string Status, string Method, long Total);
public sealed record ShiftChange(string Code, string? Previous, string Status, long Delta);
public sealed record ShiftTotals(int PaidCount, long Cash, long Transfer, int PendingCount, long Pending)
{
    public long Total => checked(Cash + Transfer);
}
public sealed record ShiftReport(Guid Id, int SellerId, string SellerName, DateTime OpenedAt,
    DateTime? ClosedAt, int? ClosedBy, string? Reason, string Version, ShiftTotals Current,
    ShiftTotals? Handover, IReadOnlyList<ShiftChange> Changes, IReadOnlyList<string> PendingCodes);
