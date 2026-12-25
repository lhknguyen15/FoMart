using FoMart.Application.DTO;
using FoMart.Application.DTO.Sales;
using FoMart.Domain.Rules;
using FoMart.Application.DTO.Store;
using FoMart.Application.Interfaces.UnitOfWork;
using StoreEntity = FoMart.Domain.Entities.Store;

namespace FoMart.Application.Services.Store;

public sealed class StoreService(IUnitOfWork unitOfWork, SePayOptions options)
{
    // Lấy thông tin cửa hàng (core.stores, dòng duy nhất).
    public async Task<HTTPResponseData<StoreResponse?>> GetStoreAsync(CancellationToken cancellationToken)
    {
        var store = await unitOfWork.StoreRepository.GetSettingsAsync(cancellationToken);
        if (store is null)
        {
            return new HTTPResponseData<StoreResponse?>
            {
                DataResponse = null,
                Message = StoreResponseMessageDTO.StoreNotConfigured,
                StatusCode = 500
            };
        }

        return new HTTPResponseData<StoreResponse?>
        {
            DataResponse = Map(store),
            Message = StoreResponseMessageDTO.GetStoreSuccess,
            StatusCode = 200
        };
    }

    // Lấy tài khoản nhận chuyển khoản (bank_bin, bank_account_no, bank_account_name) để vẽ mã VietQR.
    public async Task<HTTPResponseData<StorePaymentResponse?>> GetPaymentAsync(CancellationToken cancellationToken)
    {
        var store = await unitOfWork.StoreRepository.GetSettingsAsync(cancellationToken);
        if (store is null)
            return HTTPResponse.Fail<StorePaymentResponse>(500, StoreResponseMessageDTO.StoreNotConfigured);
        var payment = PaymentOf(store);
        if (!IsReady(payment))
            return HTTPResponse.Fail<StorePaymentResponse>(404, StoreResponseMessageDTO.PaymentNotConfigured);

        return HTTPResponse.Success(payment!, StoreResponseMessageDTO.GetPaymentSuccess);
    }

    public async Task<HTTPResponseData<StoreSettingsResponse?>> GetSettingsAsync(CancellationToken cancellationToken)
    {
        var store = await unitOfWork.StoreRepository.GetSettingsAsync(cancellationToken);
        return store is null
            ? HTTPResponse.Fail<StoreSettingsResponse>(500, StoreResponseMessageDTO.StoreNotConfigured)
            : HTTPResponse.Success(Settings(store), StoreResponseMessageDTO.GetStoreSuccess);
    }

    public async Task<HTTPResponseData<StoreSettingsResponse?>> SaveSettingsAsync(
        SaveStoreSettingsRequest input, int userId, CancellationToken cancellationToken)
    {
        await using var write = await unitOfWork.BeginWriteAsync(cancellationToken);
        var payments = unitOfWork.PaymentRepository;
        var store = await payments.LockStoreAsync(cancellationToken);
        if (store is null)
            return HTTPResponse.Fail<StoreSettingsResponse>(500, StoreResponseMessageDTO.StoreNotConfigured);
        if (input.Version != Convert.ToBase64String(store.RowVersion))
            return HTTPResponse.Fail<StoreSettingsResponse>(409, StoreResponseMessageDTO.Conflict);

        var enable = input.SePayEnabled ?? store.SePayEnabled;
        bool changed = input.Payment?.BankBin != store.BankBin || input.Payment?.AccountNo != store.BankAccountNo;
        if (changed && (store.SePayEnabled || ((enable || store.SePaySince != null) && await payments.HasPendingAsync(cancellationToken))))
            return HTTPResponse.Fail<StoreSettingsResponse>(409, "Tắt SePay và xử lý hóa đơn chờ trước khi đổi tài khoản.");
        if (enable && (!options.Ready || !TransferMatcher.Supported(input.Payment?.BankBin)))
            return HTTPResponse.Fail<StoreSettingsResponse>(400, "Cần khóa SePay trên máy chủ và VietQR Vietcombank.");
        if (enable && !store.SePayEnabled)
        {
            store.SePaySince = DateTime.UtcNow;
            store.SePayFloor = await payments.LastSequenceAsync(cancellationToken);
        }
        store.SePayEnabled = enable;
        store.Name = input.Name;
        store.Address = input.Address;
        store.Phone = input.Phone;
        store.BankBin = input.Payment?.BankBin;
        store.BankAccountNo = input.Payment?.AccountNo;
        store.BankAccountName = input.Payment?.AccountName;
        store.ExpiryWarnDays = input.ExpiryWarnDays;
        store.ReorderCoverDays = input.ReorderCoverDays;
        store.StaffCanSeeCost = input.StaffCanSeeCost;
        if (input.IdleLockMinutes is short minutes) store.IdleLockMinutes = minutes;
        store.UpdatedBy = userId;
        store.UpdatedAt = DateTime.UtcNow;
        // One UPDATE with row_version in the predicate. API maps concurrent updates to 409.
        await unitOfWork.SaveChangesAsync(cancellationToken);
        await write.CommitAsync(cancellationToken);
        return HTTPResponse.Success(Settings(store), StoreResponseMessageDTO.Saved);
    }

    private StoreSettingsResponse Settings(StoreEntity store) =>
        new(store.Name, store.Address, store.Phone, PaymentOf(store), store.ExpiryWarnDays,
            store.ReorderCoverDays, store.StaffCanSeeCost, store.RowVersion, store.IdleLockMinutes, store.SePayEnabled, options.Ready);

    // Keep partial legacy values for the owner to repair. Never render them as a payment QR.
    private static StorePaymentResponse? PaymentOf(StoreEntity store) =>
        store.BankBin is null && store.BankAccountNo is null && store.BankAccountName is null ? null :
            new(store.BankBin?.Trim() ?? "", store.BankAccountNo?.Trim() ?? "", store.BankAccountName?.Trim() ?? "");

    private static bool IsReady(StorePaymentResponse? payment) =>
        payment is { BankBin.Length: 6, AccountNo.Length: >= 1 and <= 30, AccountName.Length: >= 1 and <= 100 }
        && payment.BankBin.All(char.IsAsciiDigit) && payment.AccountNo.All(char.IsAsciiDigit);

    private static StoreResponse Map(StoreEntity store) =>
        new(store.Name, store.Address, store.Phone, IsReady(PaymentOf(store)));
}
