using FoMart.Application.DTO;
using FoMart.Application.DTO.Sales;
using FoMart.Domain.Entities;

namespace FoMart.Application.Interfaces.Repositories;

// Hóa đơn cùng bảng con: sale_lines.
public interface ISaleRepository : IRepositoryBase<Sale>
{
    Task LockCreationAsync(Guid id, CancellationToken ct);
    Task LockShiftAsync(int seller, bool exclusive, CancellationToken ct);
    Task<SalesShift?> ShiftAsync(Guid id, CancellationToken ct);
    Task<int?> ShiftSellerAsync(Guid id, CancellationToken ct);
    Task<Guid?> ActiveShiftAsync(int seller, CancellationToken ct);
    void AddShift(SalesShift shift);
    Task<PagedResult<SalesShift>> ShiftsAsync(int? seller, int page, bool active, CancellationToken ct);
    Task<ShiftTotals?> OutsideAsync(DateTime start, DateTime until, CancellationToken ct);
    Task<List<ShiftBill>> ShiftBillsAsync(Guid[] ids, CancellationToken ct);
    Task<Dictionary<int, string>> SellerNamesAsync(int[] ids, CancellationToken ct);
    Task<IReadOnlyList<SaleSeller>> SellersAsync(CancellationToken ct);
    Task<bool> WasCatalogPriceAsync(int unitId, long price, DateTime soldAt, CancellationToken ct);
    Task RecordApprovalAsync(Guid saleId, int ownerId, string reason, CancellationToken ct);
    Task<List<OfflineUnit>> OfflineUnitsAsync(CancellationToken ct);

    // Tìm hóa đơn có phân trang, mới nhất trước; khoảng [fromUtc, toUtc) theo giờ bán (UTC).
    Task<PagedResult<SaleListItemResponse>> SearchAsync(
        SaleSearchRequest request, DateTime? fromUtc, DateTime? toUtc, CancellationToken cancellationToken = default);

    // Lấy hóa đơn (được theo dõi để sửa) kèm các dòng, vị trí, người bán, người hủy.
    Task<Sale?> GetWithLinesAsync(Guid saleId, CancellationToken cancellationToken = default);
}
