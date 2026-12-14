using System.Security.Cryptography;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Purchasing;
using FoMart.Domain.Entities;
using FoMart.Domain.Enums;
using FoMart.Domain.Rules;

namespace FoMart.Application.Services.Purchasing;

public sealed partial class GoodsReceiptService
{
    public async Task<HTTPResponseData<PagedResult<OpenOrder>?>> OpenOrdersAsync(int? supplierId, int page, CancellationToken ct)
    {
        var result = await unitOfWork.GoodsReceiptRepository.OpenOrdersAsync(supplierId, page, ct);
        return HTTPResponse.Success(result, "Đã tải phiếu đặt đang giao.");
    }

    public async Task<HTTPResponseData<GoodsReceiptResponse?>> LinkAsync(int receiptId, LinkOrderRequest request, string? role, CancellationToken ct)
    {
        await using var write = await unitOfWork.BeginWriteAsync(ct);
        var receipt = await unitOfWork.GoodsReceiptRepository.GetWithLinesAsync(receiptId, ct);
        if (receipt == null) return Fail(404, PurchasingResponseMessageDTO.ReceiptNotFound);
        if (receipt.Status != GoodsReceiptStatus.Draft || receipt.ReceiptLines.Count != 0)
            return Fail(409, "Chỉ đổi phiếu đặt khi nháp chưa có hàng.");
        receipt.PurchaseOrderId = request.PurchaseOrderId;
        if (request.PurchaseOrderId.HasValue)
        {
            receipt.SupplierId = null;
            var error = await ValidateOrderAsync(receipt, null, ct);
            if (error != null) return error;
        }
        await unitOfWork.SaveChangesAsync(ct);
        await write.CommitAsync(ct);
        return await BuildResponseAsync(receiptId, await GetViewContextAsync(role, ct), "Đã cập nhật phiếu đặt.", 200, ct);
    }

    private static string State(IReadOnlyList<OrderReadRow> rows) =>
        ReceivingRules.Status(rows.Select(x => ((long)x.Qty!.Value * x.Factor!.Value, x.ReceivedBaseQty)));

    private async Task<HTTPResponseData<GoodsReceiptResponse?>?> ValidateOrderAsync(
        GoodsReceipt receipt, CompleteGoodsReceiptRequest? confirm, CancellationToken ct, bool cancel = false)
    {
        if (receipt.PurchaseOrderId is not int id)
            return confirm?.ReviewVersion == null ? null : Fail(409, "Liên kết phiếu đặt đã thay đổi.");
        await unitOfWork.GoodsReceiptRepository.LockOrderAsync(id, ct);
        var rows = await unitOfWork.PurchaseOrderRepository.ReadAsync(id, null, ct);
        if (rows.Count == 0) return Fail(404, "Không tìm thấy phiếu đặt.");
        var header = rows[0];
        if (!header.HasSnapshot || rows.Any(x => x.LineNo == null || x.ReceivedBaseQty / x.Factor != x.ReceivedQty)
            || rows.DistinctBy(x => x.ProductId).Count() != rows.Count || State(rows) != header.Status)
            return Fail(409, "Phiếu đặt thiếu dữ liệu chốt hoặc tiến độ không khớp. Cần đối chiếu trước khi nhận.");
        if (!cancel)
        {
            if (header.Status is not ("ordered" or "partial")) return Fail(409, "Phiếu đặt đã đóng.");
            var supplier = await unitOfWork.PurchaseOrderRepository.LockSupplierAsync(header.SupplierId, ct);
            if (supplier?.IsActive != true) return Fail(409, "Nhà cung cấp đã ngừng hoạt động.");
        }
        if (receipt.SupplierId != null && receipt.SupplierId != header.SupplierId)
            return Fail(400, "Nhà cung cấp phải khớp phiếu đặt.");
        receipt.SupplierId = header.SupplierId;
        if (receipt.ReceiptLines.Any(l => !rows.Any(x => x.ProductId == l.ProductId)))
            return Fail(400, "Hàng ngoài phiếu đặt. Vui lòng lập phiếu nhập riêng.");
        if (confirm == null) return null;

        var catalog = await unitOfWork.PurchaseOrderRepository.LockCatalogAsync(
            receipt.ReceiptLines.Select(l => new PurchaseOrderInput(l.ProductId, l.UnitId, l.ProductUnit.Factor, l.Qty)).ToList(), ct);
        if (catalog.Any(x => x.ProductStatus != "active" || x.UnitActive != true || x.BaseUnitName == null))
            return Fail(409, "Mặt hàng hoặc đơn vị nhập đã ngừng hoạt động.");
        var review = Compare(receipt, rows);
        if (review.ReviewVersion != confirm.ReviewVersion)
            return Fail(409, "Phiếu đã thay đổi hoặc chưa được xem lại. Tải lại và kiểm tra số lượng trước khi nhập.");
        if (review.Lines.Any(x => x.ProjectedBaseQty / x.Factor > int.MaxValue))
            return Fail(400, "Tổng số lượng nhận vượt giới hạn.");
        if (!confirm.ConfirmOverage && review.Lines.Any(x => x.ReceiptBaseQty > 0 && x.ExcessBaseQty > 0))
            return Fail(409, "Cần xác nhận số lượng nhận thừa.");
        if (receipt.ReceiptLines.Any(l => !l.ProductUnit.IsActive || l.ProductUnit.Product.Status == ProductStatus.Inactive
            || (long)l.ProductUnit.Factor * l.Qty != l.BaseQty))
            return Fail(409, "Mặt hàng hoặc đơn vị nhập đã thay đổi.");
        return null;
    }

    private static ReceiptReconciliation Compare(GoodsReceipt receipt, IReadOnlyList<OrderReadRow> rows)
    {
        bool draft = receipt.Status == GoodsReceiptStatus.Draft;
        var amounts = receipt.ReceiptLines.GroupBy(x => x.ProductId).ToDictionary(g => g.Key, g => g.Sum(l => (long)l.BaseQty));
        var lines = rows.Select(x =>
        {
            var ordered = (long)x.Qty!.Value * x.Factor!.Value;
            var amount = amounts.GetValueOrDefault(x.ProductId!.Value);
            var projected = x.ReceivedBaseQty + (draft ? amount : 0);
            return new ReceivingLine(x.ProductId.Value, x.ProductName!, x.UnitName!, x.BaseUnitName!, x.Factor.Value,
                ordered, x.ReceivedBaseQty, amount, projected, Math.Max(0,ordered-projected), Math.Max(0,projected-ordered));
        }).ToArray();
        // Cả sửa dòng nháp và thay đổi tiến độ đều tăng rowversion của đầu phiếu tương ứng.
        string? version = draft ? Convert.ToHexString(SHA256.HashData(
            new ReadOnlySpan<byte>([.. receipt.RowVersion, .. rows[0].OrderVersion]))) : null;
        return new(rows[0].Status, version, lines);
    }

    private async Task SaveProgressAsync(GoodsReceipt receipt, CancellationToken ct)
    {
        if (receipt.PurchaseOrderId is not int id) return;
        var rows = await unitOfWork.PurchaseOrderRepository.ReadAsync(id, null, ct);
        await unitOfWork.GoodsReceiptRepository.UpdateProgressAsync(id, State(rows), ct);
    }

    private async Task<GoodsReceiptResponse> MapAsync(GoodsReceipt receipt, ViewContext view, CancellationToken ct)
    {
        var result = Map(receipt, view);
        if (receipt.PurchaseOrderId is not int id) return result;
        var rows = await unitOfWork.PurchaseOrderRepository.ReadAsync(id, null, ct);
        if (rows.Count == 0 || rows.Any(x => !x.HasSnapshot || x.LineNo == null)) return result;
        return result with { PurchaseOrderCode = rows[0].Code, Reconciliation = Compare(receipt, rows) };
    }
}
