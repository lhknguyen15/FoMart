using FoMart.Application.DTO;
using FoMart.Application.DTO.Sales;
using FoMart.Domain.Entities;

namespace FoMart.Application.Interfaces.Repositories;

public interface IPaymentRepository
{
    Task<Store> LockStoreAsync(CancellationToken ct);
    Task<long> LastSequenceAsync(CancellationToken ct);
    Task<bool> HasPendingAsync(CancellationToken ct);
    Task<Guid?> FindSaleAsync(string code, CancellationToken ct);
    Task<PaymentTransaction?> FindAsync(long id, CancellationToken ct);
    Task<List<PaymentTransaction>> LinkedAsync(Guid id, CancellationToken ct);
    void Add(PaymentTransaction payment);
    Task<PagedResult<PaymentView>> SearchAsync(int page, string? status, CancellationToken ct);
    Task<List<PaymentUpdate>> UpdatesAsync(CancellationToken ct);
}
