using FoMart.Application.DTO;
using FoMart.Application.DTO.Purchasing;
using FoMart.Domain.Entities;

namespace FoMart.Application.Interfaces.Repositories;

public interface IPurchaseOrderRepository : IRepositoryBase<PurchaseOrder>
{
    Task<PagedResult<PurchaseOrderSummary>> SearchAsync(int page, int? supplierId, string? status, CancellationToken ct);
    Task<IReadOnlyList<OrderReadRow>> ReadAsync(int? id, Guid? requestId, CancellationToken ct);
    Task LockRequestAsync(Guid requestId, CancellationToken ct);
    Task<Supplier?> LockSupplierAsync(int id, CancellationToken ct);
    Task<IReadOnlyList<OrderCatalogRow>> LockCatalogAsync(IReadOnlyList<PurchaseOrderInput> lines, CancellationToken ct);
    Task SaveSnapshotAsync(int id, Guid requestId, string supplier, IReadOnlyList<PurchaseOrderLine> lines,
        IReadOnlyList<OrderCatalogRow> catalog, CancellationToken ct);
}
