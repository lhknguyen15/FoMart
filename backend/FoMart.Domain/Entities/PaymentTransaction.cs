namespace FoMart.Domain.Entities;

public partial class Store
{
    public bool SePayEnabled { get; set; }
    public DateTime? SePaySince { get; set; }
    public long SePayFloor { get; set; }
}

public partial class Sale
{
    public string? PaymentSource { get; set; }
}

public sealed class PaymentTransaction
{
    public long Id { get; set; }
    public byte[] Fingerprint { get; set; } = [];
    public long Amount { get; set; }
    public long Difference { get; set; }
    public DateTime OccurredAt { get; set; }
    public DateTime ReceivedAt { get; set; }
    public Guid? SaleId { get; set; }
    public string? Code { get; set; }
    public string Status { get; set; } = "unmatched";
    public string Source { get; set; } = "sepay";
    public int? AssignedBy { get; set; }
    public DateTime? AssignedAt { get; set; }
    public string? Reason { get; set; }
    public bool Conflict { get; set; }
    public byte[] Version { get; set; } = [];
}
