using FoMart.Application.DTO;
using FoMart.Application.DTO.Inventory;
using FoMart.Domain.Entities;

namespace FoMart.Application.Interfaces.Repositories;

public interface IStockCountRepository : IRepositoryBase<StockCount>
{
    // ADR-0006: lưu primary cost trước cân bằng lô, cùng transaction duyệt.
    Task AddLossSnapshotAsync(int lineId, long qty, long unknownQty, decimal knownCost, CancellationToken cancellationToken);
    // Danh sách phiếu có phân trang.
    Task<PagedResult<StockCountListItemResponse>> SearchAsync(StockCountSearchRequest request, CancellationToken cancellationToken);
    // Khóa phiếu trước khi sửa/gửi/duyệt để không thêm dòng đồng thời lúc gửi.
    Task LockAsync(int id, CancellationToken cancellationToken);
    // Phiếu và thông tin hiển thị.
    Task<StockCount?> GetWithLinesAsync(int id, CancellationToken cancellationToken);
    // Sản phẩm thuộc phạm vi (gồm sản phẩm tồn 0); suggested gồm needs_count và quá kỳ kiểm.
    Task<IReadOnlyList<int>> GetProductIdsAsync(CreateStockCountRequest request, int intervalDays, CancellationToken cancellationToken);
    // Snapshot mọi vị trí hợp lệ cho phạm vi, gọi sau khi đã khóa sản phẩm.
    Task<IReadOnlyList<StockCountSnapshot>> SnapshotAsync(IReadOnlyList<int> productIds, int? locationId, CancellationToken cancellationToken);
    // Tồn tổng hiện tại ở một vị trí; snapshot và submit dùng cùng phép tổng.
    Task<int> GetQtyAsync(int productId, int locationId, CancellationToken cancellationToken);
    // Không cho hai phiếu mở cùng kiểm một sản phẩm × vị trí.
    Task<bool> HasOpenLineAsync(int productId, int locationId, int? exceptCountId, CancellationToken cancellationToken);
    // Kiểm chồng phạm vi bằng một truy vấn thay vì mỗi dòng một truy vấn.
    Task<bool> HasOpenScopeAsync(IReadOnlyList<int> productIds, int? locationId, CancellationToken cancellationToken);
    // Giá vốn gần nhất có thể xác định.
    Task<decimal?> GetLatestCostAsync(int productId, CancellationToken cancellationToken);
    // Bỏ cờ và cập nhật ngày kiểm cho sản phẩm đã kiểm, giữ cờ nếu vị trí khác vẫn âm.
    Task MarkCountedAsync(IReadOnlyList<int> productIds, DateTime now, CancellationToken cancellationToken);
}
