namespace FoMart.Domain.Entities;

public partial class Sale
{
    public Guid? ShiftId { get; set; }
}

public sealed class SalesShift
{
    public Guid Id { get; set; }
    public int SellerId { get; set; }
    public DateTime OpenedAt { get; set; }
    public DateTime? ClosedAt { get; set; }
    public int? ClosedBy { get; set; }
    public Guid? CloseId { get; set; }
    public string? Reason { get; set; }
    public string? Handover { get; set; }
}
