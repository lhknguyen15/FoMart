using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Sales;
using FoMart.Application.Interfaces.UnitOfWork;
using FoMart.Domain.Entities;
using FoMart.Domain.Enums;
using FoMart.Domain.Rules;

namespace FoMart.Application.Services.Sales;

public sealed class PaymentService(IUnitOfWork work, SaleService sales, TimeProvider clock)
{
    public Task<PagedResult<PaymentView>> SearchAsync(int page, string? status, CancellationToken ct) =>
        work.PaymentRepository.SearchAsync(page, status, ct);

    public Task<List<PaymentUpdate>> UpdatesAsync(CancellationToken ct) => work.PaymentRepository.UpdatesAsync(ct);

    public async Task<int> ReceiveAsync(TransferNotification input, CancellationToken ct)
    {
        if (input.Id <= 0 || input.TransferAmount <= 0 || input.TransferType is not ("in" or "out")
            || string.IsNullOrWhiteSpace(input.Gateway) || string.IsNullOrWhiteSpace(input.AccountNumber)
            || input.Content is null || !DateTimeOffset.TryParseExact(input.TransactionDate + " +07:00",
                "yyyy-MM-dd HH:mm:ss zzz", CultureInfo.InvariantCulture, DateTimeStyles.None, out var local))
            return 400;
        if (input.TransferType == "out") return Ignore("out");
        await using var write = await work.BeginWriteAsync(ct);
        var repo = work.PaymentRepository;
        var store = await repo.LockStoreAsync(ct);
        if (!store.SePayEnabled) return Ignore("disabled");
        if (!TransferMatcher.Supported(store.BankBin) || input.Gateway != "Vietcombank" || input.AccountNumber != store.BankAccountNo)
            return Ignore("account");

        var fingerprint = SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(input));
        var previous = await repo.FindAsync(input.Id, ct);
        if (previous != null)
        {
            if (previous.Fingerprint.SequenceEqual(fingerprint)) return 200;
            previous.Conflict = true;
            await work.SaveChangesAsync(ct);
            await write.CommitAsync(ct);
            return 409;
        }

        var now = clock.GetUtcNow().UtcDateTime;
        var payment = new PaymentTransaction {
            Id = input.Id, Amount = input.TransferAmount, OccurredAt = local.UtcDateTime, ReceivedAt = now,
            Fingerprint = fingerprint, Code = TransferMatcher.Extract(input.Content, input.Code)
        };
        if (!string.IsNullOrWhiteSpace(input.SubAccount) || store.SePaySince == null ||
            !TransferMatcher.Eligible(payment.OccurredAt, store.SePaySince.Value) || payment.OccurredAt > now.AddMinutes(5))
            payment.Status = "review";
        else if (payment.Code != null)
        {
            var sale = await ResolveAsync(payment.Code, ct);
            if (sale != null && sale.PaymentMethod == PaymentMethod.Transfer)
            {
                if (!Eligible(payment, sale, store.SePayFloor)) payment.Status = "review";
                else if (sale.Status is SaleStatus.Cancelled or SaleStatus.Paid)
                {
                    payment.SaleId = sale.Id;
                    payment.Status = sale.Status == SaleStatus.Cancelled ? "refund_needed" : "review";
                }
                else if ((await repo.LinkedAsync(sale.Id, ct)).Count != 0) payment.Status = "review";
                else payment = await ApplyAsync(payment, sale, write, null, ct);
            }
            else if (sale != null) payment.Status = "review";
        }

        repo.Add(payment);
        await work.SaveChangesAsync(ct);
        await write.CommitAsync(ct);
        return 200;
    }

    private static readonly System.Diagnostics.Metrics.Meter Meter = new("FoMart.SePay");
    private static readonly System.Diagnostics.Metrics.Counter<long> Ignored = Meter.CreateCounter<long>("sepay.ignored");
    private static int Ignore(string reason)
    {
        Ignored.Add(1, new KeyValuePair<string, object?>("reason", reason));
        return 200;
    }

    private static bool Eligible(PaymentTransaction payment, Sale sale, long floor) =>
        sale.Seq > floor && TransferMatcher.Eligible(payment.OccurredAt, sale.CreatedAt)
        && TransferMatcher.Eligible(payment.OccurredAt, sale.SyncedAt);

    private async Task<Sale?> ResolveAsync(string code, CancellationToken ct)
    {
        var id = await work.PaymentRepository.FindSaleAsync(code, ct);
        return id == null ? null : await work.SaleRepository.GetWithLinesAsync(id.Value, ct);
    }

    public async Task<bool> AssignAsync(long id, AssignPaymentRequest request, int actor, CancellationToken ct)
    {
        await using var write = await work.BeginWriteAsync(ct);
        var repo = work.PaymentRepository;
        var store = await repo.LockStoreAsync(ct);
        var payment = await repo.FindAsync(id, ct);
        if (payment is not { Status: "unmatched", Conflict: false } ||
            Convert.ToBase64String(payment.Version) != request.Version) return false;
        var sale = await ResolveAsync(request.Code, ct);
        if (sale is not { Status: SaleStatus.PendingPayment, PaymentMethod: PaymentMethod.Transfer } ||
            payment.Amount < sale.Total || !Eligible(payment, sale, store.SePayFloor) ||
            (await repo.LinkedAsync(sale.Id, ct)).Count != 0) return false;
        payment = await ApplyAsync(payment, sale, write, actor, ct);
        payment.Source = "assignment";
        payment.Reason = request.Reason.Trim();
        payment.AssignedBy = actor;
        payment.AssignedAt = clock.GetUtcNow().UtcDateTime;
        await work.SaveChangesAsync(ct);
        await write.CommitAsync(ct);
        return true;
    }

    private async Task<PaymentTransaction> ApplyAsync(PaymentTransaction payment, Sale sale,
        IWriteScope write, int? actor, CancellationToken ct)
    {
        var status = "underpaid";
        if (payment.Amount >= sale.Total)
        {
            await write.MarkBeforeSaleAsync(ct);
            if (await sales.TrySettleAsync(sale, actor ?? sale.CreatedBy, ct))
            {
                sale.PaymentSource = actor.HasValue ? "assignment" : "sepay";
                status = "matched";
            }
            else
            {
                // FEFO may have already moved stock. Keep only the incoming payment.
                await write.UndoSaleAsync(ct);
                if (actor.HasValue) payment = (await work.PaymentRepository.FindAsync(payment.Id, ct))!;
                status = "awaiting_check";
            }
        }
        payment.Status = status;
        payment.Code = sale.Code;
        payment.SaleId = sale.Id;
        payment.Difference = Math.Abs(payment.Amount - sale.Total);
        return payment;
    }
}
