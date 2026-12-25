using FoMart.Application.DTO;
using FoMart.Application.DTO.Sales;
using FoMart.Application.Interfaces.Repositories;
using FoMart.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace FoMart.Infrastructure.Repositories;

public sealed class PaymentRepository(FoMartDbContext db) : IPaymentRepository
{
    private DbSet<PaymentTransaction> Payments => db.Set<PaymentTransaction>();

    public Task<Store> LockStoreAsync(CancellationToken ct) =>
        db.Set<Store>().FromSqlRaw("SELECT * FROM core.stores WITH (UPDLOCK, ROWLOCK) WHERE id=1").SingleAsync(ct);

    public async Task<long> LastSequenceAsync(CancellationToken ct) =>
        await db.Sales.MaxAsync(s => (long?)s.Seq, ct) ?? 0;

    public Task<bool> HasPendingAsync(CancellationToken ct) => db.Sales.AnyAsync(s => s.Status == "pending_payment", ct);
    public Task<Guid?> FindSaleAsync(string code, CancellationToken ct) =>
        db.Sales.Where(s => s.Code == code).Select(s => (Guid?)s.Id).SingleOrDefaultAsync(ct);
    public Task<PaymentTransaction?> FindAsync(long id, CancellationToken ct) => Payments.SingleOrDefaultAsync(p => p.Id == id, ct);
    public Task<List<PaymentTransaction>> LinkedAsync(Guid id, CancellationToken ct) =>
        Payments.Where(p => p.SaleId == id).ToListAsync(ct);
    public void Add(PaymentTransaction payment) => Payments.Add(payment);

    public async Task<PagedResult<PaymentView>> SearchAsync(int page, string? status, CancellationToken ct)
    {
        var query = Payments.AsNoTracking();
        if (status == "review") query = query.Where(p => p.Status == "review" || p.Conflict || (p.Status == "matched" && p.Difference > 0));
        else if (!string.IsNullOrEmpty(status)) query = query.Where(p => p.Status == status);
        var count = await query.CountAsync(ct);
        var rows = await query.OrderByDescending(p => p.ReceivedAt).ThenByDescending(p => p.Id)
            .Skip((page-1)*20).Take(20)
            .Select(p => new PaymentView(p.Id,p.Code,p.Amount,p.Difference,p.Status,p.OccurredAt,p.Source,p.Conflict,p.Version))
            .ToListAsync(ct);
        return new(rows,page,20,count);
    }

    public Task<List<PaymentUpdate>> UpdatesAsync(CancellationToken ct)
    {
        var recent = Payments.Where(p => p.Status == "matched")
            .OrderByDescending(p => p.ReceivedAt).ThenByDescending(p => p.Id).Take(100).Select(p => p.Id);
        return Payments.AsNoTracking()
            .Where(p => p.Status == "underpaid" || p.Status == "awaiting_check" || recent.Contains(p.Id))
            .OrderByDescending(p => p.Version)
            .Select(p => new PaymentUpdate(p.SaleId, p.Code, p.Amount, p.Difference, p.Status, p.Source, p.Version))
            .ToListAsync(ct);
    }
}
