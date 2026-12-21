using FoMart.Application.DTO;
using FoMart.Application.DTO.Inventory;
using FoMart.Domain.Entities;

namespace FoMart.Application.Interfaces.Repositories;

public interface ITransferRepository : IRepositoryBase<Transfer>
{
    Task LockRequestAsync(Guid id, CancellationToken ct);
    Task<IReadOnlyList<Location>> LocationsAsync(bool hold, CancellationToken ct);
    Task<IReadOnlyDictionary<int, bool>> TrackingAsync(int[] ids, CancellationToken ct);
    Task<PagedResult<TransferSuggestion>> SuggestionsAsync(int from, int destination, DateOnly today, TransferFilter filter, CancellationToken ct);
    Task<PagedResult<TransferResponse>> ListAsync(TransferFilter filter, CancellationToken ct);
    Task<TransferResponse?> DetailAsync(int id, CancellationToken ct);
}
