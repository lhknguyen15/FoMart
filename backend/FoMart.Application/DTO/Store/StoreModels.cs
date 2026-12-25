using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace FoMart.Application.DTO.Store;

// GET /api/stores: thông tin cửa hàng hiển thị trên giao diện (UC-11).
public sealed record StoreResponse(
    string Name,
    string? Address,
    string? Phone,
    bool HasBankAccount);

// GET /api/stores/payment: tài khoản nhận chuyển khoản để vẽ mã VietQR (UC-05). Cần đăng nhập:
// endpoint công khai GET /api/stores không trả số tài khoản.
public sealed record StorePaymentResponse(
    string BankBin,
    string AccountNo,
    string AccountName);

public sealed record StoreSettingsResponse(
    string Name, string? Address, string? Phone, StorePaymentResponse? Payment,
    short ExpiryWarnDays, short ReorderCoverDays, bool StaffCanSeeCost, byte[] Version, short IdleLockMinutes,
    bool SePayEnabled, bool SePayReady);

public sealed record StorePaymentRequest
{
    [Required, RegularExpression(@"^[0-9]{6}$", ErrorMessage = "BIN phải có 6 chữ số.")]
    public string BankBin { get; init => field = value?.Trim() ?? ""; } = "";

    [Required, RegularExpression(@"^[0-9]{1,30}$", ErrorMessage = "Số tài khoản gồm 1–30 chữ số.")]
    public string AccountNo { get; init => field = value?.Trim() ?? ""; } = "";

    [Required, StringLength(100)]
    public string AccountName { get; init => field = value?.Trim() ?? ""; } = "";
}

public sealed record SaveStoreSettingsRequest
{
    [Required, StringLength(150)]
    public string Name { get; init => field = value?.Trim() ?? ""; } = "";

    [JsonRequired, StringLength(300)]
    public string? Address { get; init => field = string.IsNullOrWhiteSpace(value) ? null : value.Trim(); }

    [JsonRequired, StringLength(15, MinimumLength = 8), RegularExpression(@"^\+?[0-9]+$")]
    public string? Phone { get; init => field = string.IsNullOrWhiteSpace(value) ? null : value.Trim(); }

    [JsonRequired]
    public StorePaymentRequest? Payment { get; init; }

    [Range(1, 365), JsonNumberHandling(JsonNumberHandling.Strict)]
    public short ExpiryWarnDays { get; init; }

    [Range(1, 365), JsonNumberHandling(JsonNumberHandling.Strict)]
    public short ReorderCoverDays { get; init; }

    [JsonRequired]
    public bool StaffCanSeeCost { get; init; }

    [Range(1, 480), JsonNumberHandling(JsonNumberHandling.Strict)]
    public short? IdleLockMinutes { get; init => field = value ?? 0; }

    public bool? SePayEnabled { get; init; }
    public string? Version { get; init; }
}
