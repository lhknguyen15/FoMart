using FoMart.Application.DTO;
using FoMart.Application.DTO.Purchasing;
using FoMart.Application.Interfaces.UnitOfWork;
using FoMart.Domain.Entities;
using FoMart.Domain.Rules;
using static FoMart.Application.DTO.Purchasing.PurchasingResponseMessageDTO;

namespace FoMart.Application.Services.Purchasing;

public sealed class PurchaseOrderService(IUnitOfWork work, TimeProvider clock)
{
    public async Task<HTTPResponseData<PagedResult<PurchaseOrderSummary>?>> SearchAsync(
        int page, int? supplierId, string? status, CancellationToken ct)
    {
        if (page < 1 || supplierId is <= 0 || status is not (null or "ordered" or "partial" or "received" or "cancelled"))
            return HTTPResponse.Fail<PagedResult<PurchaseOrderSummary>>(400, InvalidOrderFilter);
        return HTTPResponse.Success(await work.PurchaseOrderRepository.SearchAsync(page, supplierId, status, ct), OrdersLoaded);
    }

    public async Task<HTTPResponseData<PurchaseOrderDetail?>> GetAsync(int? id, Guid? requestId, int userId, CancellationToken ct)
    {
        var detail = await ReadAsync(id, requestId, ct);
        if (detail is null || (requestId.HasValue && detail.CreatedBy != userId))
            return HTTPResponse.Fail<PurchaseOrderDetail>(404, OrderNotFound);
        return HTTPResponse.Success(detail, OrdersLoaded);
    }

    public async Task<HTTPResponseData<PurchaseOrderDetail?>> CreateAsync(CreatePurchaseOrderRequest request,
        int userId, CancellationToken ct)
    {
        var lines = request.Lines;
        var note = PurchaseOrderRules.NormalizeNote(request.Note);
        if (request.RequestId == Guid.Empty || request.SupplierId <= 0 || note?.Length > 500 ||
            lines is null || lines.Count is < 1 or > PurchaseOrderRules.MaxLines)
            return HTTPResponse.Fail<PurchaseOrderDetail>(400, InvalidOrder);

        var products = new HashSet<int>();
        for (int i = 0; i < lines.Count; i++)
        {
            var line = lines[i];
            if (line is null || line.ProductId <= 0 || !products.Add(line.ProductId))
                return LineError(400, i, InvalidOrderProduct);
            if (line.UnitId <= 0 || line.Factor <= 0) return LineError(400, i, InvalidOrderUnit);
            if (!PurchaseOrderRules.ValidQuantity(line.Qty, line.Factor)) return LineError(400, i, InvalidOrderQty);
        }

        await using var transaction = await work.BeginWriteAsync(ct);
        var repo = work.PurchaseOrderRepository;
        await repo.LockRequestAsync(request.RequestId, ct);
        // Đọc lại sau khi lần gửi trước kết thúc, trước mọi kiểm tra danh mục có thể đã đổi.
        var saved = await ReadAsync(null, request.RequestId, ct);
        if (saved is not null)
        {
            var original = saved.Lines.Select(l => new PurchaseOrderInput(l.ProductId, l.UnitId, l.Factor, l.Qty));
            if (saved.CreatedBy != userId || saved.SupplierId != request.SupplierId || saved.Note != note ||
                !original.SequenceEqual(lines))
                return HTTPResponse.Fail<PurchaseOrderDetail>(409, OrderKeyConflict);
            return HTTPResponse.Success(saved, OrdersLoaded);
        }

        var supplier = await repo.LockSupplierAsync(request.SupplierId, ct);
        if (supplier is null || !supplier.IsActive)
            return HTTPResponse.Fail<PurchaseOrderDetail>(supplier is null ? 404 : 409, InvalidOrderSupplier);
        var catalog = await repo.LockCatalogAsync(lines, ct);
        var entities = new List<PurchaseOrderLine>(lines.Count);
        for (int i = 0; i < lines.Count; i++)
        {
            var line = lines[i];
            var current = catalog[i];
            if (current.ProductStatus is not "active")
                return LineError(current.ProductStatus is null ? 404 : 409, i, InvalidOrderProduct);
            if (current.UnitProductId != line.ProductId || current.UnitActive != true ||
                current.BaseUnitName is null || current.Factor != line.Factor)
                return LineError(current.UnitProductId is null ? 404 : 409, i, InvalidOrderUnit);
            entities.Add(new PurchaseOrderLine { ProductId = line.ProductId, UnitId = line.UnitId, Qty = line.Qty });
        }

        var order = new PurchaseOrder
        {
            SupplierId = supplier.Id, CreatedBy = userId, CreatedAt = clock.GetUtcNow().UtcDateTime,
            Note = note, Status = "ordered", PurchaseOrderLines = entities
        };
        await repo.AddAsync(order, ct);
        await work.SaveChangesAsync(ct);
        await repo.SaveSnapshotAsync(order.Id, request.RequestId, supplier.Name, entities, catalog, ct);
        var detail = await ReadAsync(order.Id, null, ct) ?? throw new InvalidOperationException(OrderNotFound);
        await transaction.CommitAsync(ct);
        return HTTPResponse.Success(detail, OrderCreated, 201);
    }

    private static HTTPResponseData<PurchaseOrderDetail?> LineError(int status, int index, string reason) =>
        HTTPResponse.Fail<PurchaseOrderDetail>(status, $"Dòng {index + 1} · {reason}");

    private async Task<PurchaseOrderDetail?> ReadAsync(int? id, Guid? requestId, CancellationToken ct)
    {
        var rows = await work.PurchaseOrderRepository.ReadAsync(id, requestId, ct);
        if (rows.Count == 0) return null;
        var header = rows[0];
        bool complete = header.HasSnapshot && rows.All(r => r.LineNo.HasValue);
        var lines = rows.Where(r => r.LineId.HasValue).Select((r, i) => new PurchaseOrderItem(
            r.LineId!.Value, r.LineNo ?? i + 1, r.ProductId!.Value, r.ProductName!, r.UnitId!.Value,
            r.UnitName!, r.BaseUnitName, r.Factor!.Value, r.Qty!.Value, (long)r.Factor.Value * r.Qty.Value,
            r.ReceivedQty!.Value, complete ? r.ReceivedBaseQty : null,
            complete ? r.ReceivedBaseQty % r.Factor.Value : null)).ToArray();
        var message = complete && header.Status != "cancelled"
            ? BuildMessage(header.SupplierName, header.Code, lines) : null;
        var blocked = !complete ? "Thiếu dữ liệu chốt lúc đặt."
            : !header.SupplierActive ? "Nhà cung cấp đã ngừng hoạt động."
            : rows.DistinctBy(x => x.ProductId).Count() != rows.Count
              || rows.Any(x => x.ReceivedBaseQty / x.Factor != x.ReceivedQty)
              || ReceivingRules.Status(lines.Select(l => (l.BaseQty, l.ReceivedBaseQty!.Value))) != header.Status
                ? "Tiến độ nhận chưa khớp chứng từ." : null;
        return new(header.Id, header.Code, header.SupplierId, header.SupplierName, header.Status,
            DateTime.SpecifyKind(header.CreatedAt, DateTimeKind.Utc), lines.Length, header.CreatedBy,
            header.Note, complete, message, lines, blocked);
    }

    private static string BuildMessage(string supplier, string code, PurchaseOrderItem[] lines)
    {
        var text = lines.Select(line =>
        {
            var unit = PurchaseOrderRules.SingleLine(line.UnitName);
            var pack = line.Factor == 1 ? "" : $" ({line.Factor} {PurchaseOrderRules.SingleLine(line.BaseUnitName!)}/{unit})";
            return $"{line.LineNo}. {PurchaseOrderRules.SingleLine(line.ProductName)} – {line.Qty} {unit}{pack}";
        });
        return string.Join('\n', text.Prepend($"Đặt hàng {PurchaseOrderRules.SingleLine(supplier)} – {code}"));
    }
}
