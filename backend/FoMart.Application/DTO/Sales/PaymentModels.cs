using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace FoMart.Application.DTO.Sales;

public sealed record SePayOptions(string? Secret, bool TestLoopback)
{
    public bool Ready => !string.IsNullOrWhiteSpace(Secret);
}

public sealed record TransferNotification(long Id, string Gateway, string AccountNumber, string? SubAccount,
    string TransferType, long TransferAmount, string TransactionDate, string Content, string? Code);

public sealed record AssignPaymentRequest(
    [Required, RegularExpression("HD[0-9]{8}")] string Code,
    [Required, StringLength(200)] string Reason, [Required] string Version);

public sealed record PaymentView([property: JsonNumberHandling(JsonNumberHandling.WriteAsString)] long Id,
    string? Code, long Amount, long Difference, string Status,
    DateTime OccurredAt, string Source, bool Conflict, byte[] Version);

public sealed record PaymentUpdate(Guid? SaleId, string? Code, long Amount, long Difference, string Status,
    string Source, byte[] Version);
