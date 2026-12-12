using FoMart.Application.DTO.Purchasing;
using FoMart.Domain.Entities;

namespace FoMart.Application.Interfaces.Repositories;

public interface IOrderSuggestionRepository : IRepositoryBase<PurchaseOrder>
{
    Task<IReadOnlyList<OrderSuggestionRow>> ReadAsync(DateTime startUtc, DateTime nowUtc,
        long offset, int pageSize, CancellationToken cancellationToken);
}
