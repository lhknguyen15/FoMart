using FoMart.Application.DTO;
using FoMart.Application.DTO.Inventory;
using FoMart.Application.Interfaces.UnitOfWork;
using FoMart.Domain.Entities;
using FoMart.Domain.Enums;
using FoMart.Domain.Rules;

namespace FoMart.Application.Services.Inventory;

// UC-09, BR-02/13/14/19/21: đếm mù, chốt biến động khi gửi, duyệt chênh lệch qua sổ kho.
public sealed class StockCountService(IUnitOfWork unitOfWork)
{
    // Danh sách phiếu, không trả snapshot hoặc giá vốn.
    public async Task<HTTPResponseData<PagedResult<StockCountListItemResponse>?>> SearchAsync(StockCountSearchRequest request, CancellationToken cancellationToken)
    {
        if (request.Status is { Length: > 0 } && !StockCountStatus.All.Contains(request.Status))
            return HTTPResponse.Fail<PagedResult<StockCountListItemResponse>>(400, InventoryResponseMessageDTO.CountInvalidStatus);
        return HTTPResponse.Success(await unitOfWork.StockCountRepository.SearchAsync(request, cancellationToken), InventoryResponseMessageDTO.CountLoaded);
    }

    // Đếm mù cả với chủ tiệm khi phiếu đang đếm; sau gửi chỉ chủ được thấy lệch.
    public async Task<HTTPResponseData<StockCountResponse?>> GetByIdAsync(int id, string? role, CancellationToken cancellationToken)
    {
        var count = await unitOfWork.StockCountRepository.GetWithLinesAsync(id, cancellationToken);
        return count is null ? Fail(404, InventoryResponseMessageDTO.CountNotFound) : Respond(count, role);
    }

    // Chốt snapshot theo phạm vi; khóa sản phẩm để snapshot nhất quán với các nghiệp vụ đổi tồn.
    public async Task<HTTPResponseData<StockCountResponse?>> CreateAsync(CreateStockCountRequest request, int userId, string? role, CancellationToken cancellationToken)
    {
        if (request.ScopeType is not ("location" or "category" or "suggested" or "full")
            || (request.ScopeType == "location" && request.LocationId is null)
            || (request.ScopeType == "category" && request.CategoryId is null)
            || (request.ScopeType != "category" && request.CategoryId is not null))
            return Fail(400, InventoryResponseMessageDTO.CountInvalidScope);
        if (request.LocationId is { } locationId && await unitOfWork.LocationRepository.GetByIdAsync(locationId, cancellationToken) is not { IsActive: true })
            return Fail(400, InventoryResponseMessageDTO.CountInvalidLocation);
        if (request.CategoryId is { } categoryId && await unitOfWork.CategoryRepository.GetByIdAsync(categoryId, cancellationToken) is null)
            return Fail(400, InventoryResponseMessageDTO.CountInvalidScope);

        var settings = await unitOfWork.StoreRepository.GetSettingsAsync(cancellationToken);
        var ids = await unitOfWork.StockCountRepository.GetProductIdsAsync(request, settings?.CountIntervalDays ?? 30, cancellationToken);
        await using var write = await unitOfWork.BeginWriteAsync(cancellationToken);
        await unitOfWork.StockRepository.LockProductsAsync(ids, cancellationToken);
        var snapshot = await unitOfWork.StockCountRepository.SnapshotAsync(ids, request.LocationId, cancellationToken);
        if (snapshot.Count == 0) return Fail(409, InventoryResponseMessageDTO.CountEmptyScope);
        if (snapshot.Count > 10000) return Fail(400, InventoryResponseMessageDTO.CountTooLarge);
        if (await unitOfWork.StockCountRepository.HasOpenScopeAsync(ids, request.LocationId, cancellationToken))
            return Fail(409, InventoryResponseMessageDTO.CountOverlap);
        var count = new StockCount
        {
            ScopeType = request.ScopeType, LocationId = request.LocationId, CategoryId = request.CategoryId,
            Note = Normalize(request.Note), Status = StockCountStatus.Counting, CreatedBy = userId, CreatedAt = DateTime.UtcNow,
            CountLines = [.. snapshot.Select(s => new CountLine { ProductId = s.ProductId, LocationId = s.LocationId, SystemQty = s.Qty })],
        };
        await unitOfWork.StockCountRepository.AddAsync(count, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        await write.CommitAsync(cancellationToken);
        return (await GetByIdAsync(count.Id, role, cancellationToken)) with { StatusCode = 201 };
    }

    // Lưu hoặc thêm dòng phát hiện ngoài phiếu. Số lượng đã quy về đơn vị cơ sở; NULL = chưa đếm.
    public async Task<HTTPResponseData<StockCountResponse?>> SaveLineAsync(int id, StockCountLineRequest request, int userId, string? role, CancellationToken cancellationToken)
    {
        await using var write = await unitOfWork.BeginWriteAsync(cancellationToken);
        await unitOfWork.StockCountRepository.LockAsync(id, cancellationToken);
        var count = await unitOfWork.StockCountRepository.GetWithLinesAsync(id, cancellationToken);
        if (count is null) return Fail(404, InventoryResponseMessageDTO.CountNotFound);
        if (count.Status != StockCountStatus.Counting) return Fail(409, InventoryResponseMessageDTO.CountNotCounting);
        if (role != UserRole.Owner && count.CreatedBy != userId) return Fail(403, InventoryResponseMessageDTO.CountNotCreator);
        if (await unitOfWork.ProductRepository.GetByIdAsync(request.ProductId, cancellationToken) is not { } product)
            return Fail(404, InventoryResponseMessageDTO.ProductNotFound);
        if (await unitOfWork.LocationRepository.GetByIdAsync(request.LocationId, cancellationToken) is not { IsActive: true })
            return Fail(400, InventoryResponseMessageDTO.CountInvalidLocation);
        if ((count.LocationId is { } location && location != request.LocationId)
            || (count.CategoryId is { } category && product.CategoryId != category))
            return Fail(400, InventoryResponseMessageDTO.CountOutsideScope);

        var line = count.CountLines.SingleOrDefault(l => l.ProductId == request.ProductId && l.LocationId == request.LocationId);
        if (line is null)
        {
            if (count.CountLines.Count >= 10000) return Fail(400, InventoryResponseMessageDTO.CountTooLarge);
            await unitOfWork.StockRepository.LockProductsAsync([request.ProductId], cancellationToken);
            if (await unitOfWork.StockCountRepository.HasOpenLineAsync(request.ProductId, request.LocationId, id, cancellationToken))
                return Fail(409, InventoryResponseMessageDTO.CountOverlap);
            // Thêm ngoài phiếu: snapshot tại lúc thêm; BR-19 áp dụng từ snapshot của chính dòng này.
            line = new CountLine { ProductId = request.ProductId, LocationId = request.LocationId,
                SystemQty = await unitOfWork.StockCountRepository.GetQtyAsync(request.ProductId, request.LocationId, cancellationToken) };
            count.CountLines.Add(line);
        }
        line.CountedQty = request.CountedQty;
        line.Note = Normalize(request.Note);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        await write.CommitAsync(cancellationToken);
        return await GetByIdAsync(id, role, cancellationToken);
    }

    // Gửi phiếu: chốt moves_during dưới khóa sản phẩm. Không tự coi dòng chưa đếm là số 0.
    public async Task<HTTPResponseData<StockCountResponse?>> SubmitAsync(int id, SubmitStockCountRequest request, int userId, string? role, CancellationToken cancellationToken)
    {
        await using var write = await unitOfWork.BeginWriteAsync(cancellationToken);
        await unitOfWork.StockCountRepository.LockAsync(id, cancellationToken);
        var count = await unitOfWork.StockCountRepository.GetWithLinesAsync(id, cancellationToken);
        if (count is null) return Fail(404, InventoryResponseMessageDTO.CountNotFound);
        if (count.Status != StockCountStatus.Counting) return Fail(409, InventoryResponseMessageDTO.CountNotCounting);
        if (role != UserRole.Owner && count.CreatedBy != userId) return Fail(403, InventoryResponseMessageDTO.CountNotCreator);
        if (count.CountLines.All(l => l.CountedQty is null)) return Fail(409, InventoryResponseMessageDTO.CountNothingCounted);
        if (!request.SkipUncounted && count.CountLines.Any(l => l.CountedQty is null)) return Fail(409, InventoryResponseMessageDTO.CountUncounted);
        var lines = count.CountLines.Where(l => l.CountedQty is not null).ToList();
        var ids = lines.Select(l => l.ProductId).Distinct().ToList();
        await unitOfWork.StockRepository.LockProductsAsync(ids, cancellationToken);
        var snapshots = await unitOfWork.StockCountRepository.SnapshotAsync(ids, count.LocationId, cancellationToken);
        var currentQty = snapshots.ToDictionary(s => (s.ProductId, s.LocationId), s => s.Qty);
        foreach (var line in lines)
        {
            if (!currentQty.TryGetValue((line.ProductId, line.LocationId), out var current))
                return Fail(409, InventoryResponseMessageDTO.CountInvalidLocation);
            line.MovesDuring = checked(current - line.SystemQty);
            // Diff là computed column tại DB; gọi quy tắc để kiểm overflow trước khi ghi.
            _ = CountDiffCalculator.Calculate(line.SystemQty, line.MovesDuring.Value, line.CountedQty!.Value);
        }
        count.Status = StockCountStatus.Submitted;
        count.SubmittedBy = userId;
        count.SubmittedAt = DateTime.UtcNow;
        // Không lệch + chủ tiệm: đóng ngay; nhân viên luôn cần chủ duyệt (BR-21).
        var autoApprove = role == UserRole.Owner && lines.All(l => l.CountedQty == l.SystemQty + l.MovesDuring);
        if (autoApprove) { count.Status = StockCountStatus.Approved; count.ApprovedBy = userId; count.ApprovedAt = count.SubmittedAt; }
        await unitOfWork.SaveChangesAsync(cancellationToken);
        if (autoApprove)
        {
            foreach (var line in lines) await AdjustAsync(line, userId, cancellationToken);
            await unitOfWork.SaveChangesAsync(cancellationToken);
            await unitOfWork.StockCountRepository.MarkCountedAsync([.. lines.Select(l => l.ProductId).Distinct()], count.ApprovedAt!.Value, cancellationToken);
        }
        await write.CommitAsync(cancellationToken);
        return await GetByIdAsync(id, role, cancellationToken);
    }

    // Chủ gán nguyên nhân cho từng dòng lệch rồi duyệt toàn phiếu, chỉ áp dụng chênh lệch đã chốt khi gửi.
    public async Task<HTTPResponseData<StockCountResponse?>> ApproveAsync(int id, StockCountDecisionRequest request, int userId, string? role, CancellationToken cancellationToken)
    {
        if (role != UserRole.Owner) return Fail(403, InventoryResponseMessageDTO.CountOwnerOnly);
        await using var write = await unitOfWork.BeginWriteAsync(cancellationToken);
        await unitOfWork.StockCountRepository.LockAsync(id, cancellationToken);
        var count = await unitOfWork.StockCountRepository.GetWithLinesAsync(id, cancellationToken);
        if (count is null) return Fail(404, InventoryResponseMessageDTO.CountNotFound);
        if (count.Status != StockCountStatus.Submitted) return Fail(409, InventoryResponseMessageDTO.CountNotSubmitted);
        var lines = count.CountLines.Where(l => l.CountedQty is not null).OrderBy(l => l.ProductId).ThenBy(l => l.LocationId).ToList();
        if (request.Lines.Select(l => l.LineId).Distinct().Count() != request.Lines.Count
            || request.Lines.Any(d => !lines.Any(l => l.Id == d.LineId))) return Fail(400, InventoryResponseMessageDTO.CountInvalidDecision);
        var decisions = request.Lines.ToDictionary(l => l.LineId);
        foreach (var line in lines)
        {
            decisions.TryGetValue(line.Id, out var decision);
            if (!CountDiffCalculator.ValidReason(line.Diff!.Value, decision?.Reason)) return Fail(400, InventoryResponseMessageDTO.CountInvalidReason);
            line.Reason = decision?.Reason;
            line.AdjustUnitCost = decision?.AdjustUnitCost;
            line.AdjustExpiryDate = decision?.AdjustExpiryDate;
        }
        await unitOfWork.StockRepository.LockProductsAsync([.. lines.Select(l => l.ProductId).Distinct()], cancellationToken);
        foreach (var line in lines)
        {
            var error = await AdjustAsync(line, userId, cancellationToken);
            if (error is not null) return Fail(409, error);
        }
        count.Status = StockCountStatus.Approved;
        count.ApprovedBy = userId;
        count.ApprovedAt = DateTime.UtcNow;
        await unitOfWork.SaveChangesAsync(cancellationToken);
        await unitOfWork.StockCountRepository.MarkCountedAsync([.. lines.Select(l => l.ProductId).Distinct()], count.ApprovedAt.Value, cancellationToken);
        await write.CommitAsync(cancellationToken);
        return await GetByIdAsync(id, role, cancellationToken);
    }

    // Hủy phiếu chưa duyệt, giữ tồn. Nhân viên chỉ được bỏ phiếu đang đếm do mình lập.
    public async Task<HTTPResponseData<StockCountResponse?>> CancelAsync(int id, int userId, string? role, CancellationToken cancellationToken)
    {
        await using var write = await unitOfWork.BeginWriteAsync(cancellationToken);
        await unitOfWork.StockCountRepository.LockAsync(id, cancellationToken);
        var count = await unitOfWork.StockCountRepository.GetWithLinesAsync(id, cancellationToken);
        if (count is null) return Fail(404, InventoryResponseMessageDTO.CountNotFound);
        if (count.Status is StockCountStatus.Approved or StockCountStatus.Cancelled) return Fail(409, InventoryResponseMessageDTO.CountClosed);
        if (role != UserRole.Owner && (count.CreatedBy != userId || count.Status != StockCountStatus.Counting))
            return Fail(403, InventoryResponseMessageDTO.CountOwnerOnly);
        count.Status = StockCountStatus.Cancelled;
        await unitOfWork.SaveChangesAsync(cancellationToken);
        await write.CommitAsync(cancellationToken);
        return Respond(count, role);
    }

    // Lệch âm trừ FEFO (kể cả hết hạn); lệch dương bù lô âm trước rồi tạo lô điều chỉnh.
    private async Task<string?> AdjustAsync(CountLine line, int userId, CancellationToken cancellationToken)
    {
        var diff = line.Diff!.Value;
        var stocks = await unitOfWork.StockRepository.GetLotStocksAsync([line.ProductId], line.LocationId, cancellationToken);
        var lots = (stocks.GetValueOrDefault(line.ProductId) ?? []).ToList();
        if (diff < 0)
        {
            var allocation = FefoAllocator.Allocate(lots, checked(-diff), DateOnly.FromDateTime(DateTime.UtcNow), allowExpired: true);
            foreach (var part in allocation.Allocations)
            {
                if (part.LotId is not { } lotId) return InventoryResponseMessageDTO.CountMissingLot;
                await AddMoveAsync(line, lotId, -part.Qty, part.UnitCost, userId, cancellationToken);
                var index = lots.FindIndex(l => l.LotId == lotId);
                lots[index] = lots[index] with { Qty = lots[index].Qty - part.Qty };
            }
            await unitOfWork.StockCountRepository.AddLossSnapshotAsync(line.Id, -(long)diff,
                allocation.Allocations.Where(p => p.UnitCost is null).Sum(p => (long)p.Qty),
                allocation.Allocations.Where(p => p.UnitCost is not null).Sum(p => p.Qty * p.UnitCost!.Value), cancellationToken);
            await NormalizeLotsAsync(line, lots, userId, cancellationToken);
            return null;
        }
        if (diff == 0)
        {
            await NormalizeLotsAsync(line, lots, userId, cancellationToken);
            return null;
        }
        var remaining = diff;
        foreach (var lot in lots.Where(l => l.Qty < 0).OrderBy(l => l.Kind != LotKind.Provisional).ThenBy(l => l.LotId))
        {
            var qty = Math.Min(remaining, checked(-lot.Qty));
            await AddMoveAsync(line, lot.LotId, qty, lot.UnitCost, userId, cancellationToken);
            var index = lots.FindIndex(l => l.LotId == lot.LotId);
            lots[index] = lots[index] with { Qty = lots[index].Qty + qty };
            remaining -= qty;
            if (remaining == 0) break;
        }
        if (remaining == 0)
        {
            await NormalizeLotsAsync(line, lots, userId, cancellationToken);
            return null;
        }
        var cost = line.AdjustUnitCost ?? await unitOfWork.StockCountRepository.GetLatestCostAsync(line.ProductId, cancellationToken);
        if (cost is null) return InventoryResponseMessageDTO.CountNeedsCost;
        if (line.Product.TrackExpiry && line.AdjustExpiryDate is null) return InventoryResponseMessageDTO.CountNeedsExpiry;
        line.AdjustUnitCost = cost;
        var newLot = new Lot { ProductId = line.ProductId, Kind = LotKind.CountAdjust, UnitCost = cost,
            ExpiryDate = line.Product.TrackExpiry ? line.AdjustExpiryDate : null, ReceivedAt = DateTime.UtcNow };
        await unitOfWork.StockRepository.AddLotAsync(newLot, cancellationToken);
        await unitOfWork.StockRepository.AddAsync(new StockMove { ProductId = line.ProductId, Lot = newLot,
            LocationId = line.LocationId, QtyChange = remaining, UnitCost = cost, DocType = DocType.CountAdjust,
            CountLineId = line.Id, UserId = userId }, cancellationToken);
        return null;
    }

    // Phân bổ lại phần nợ lô âm khi tổng đã khớp, ghi cặp biến động có tổng 0 vào chính dòng kiểm kê.
    private async Task NormalizeLotsAsync(CountLine line, IReadOnlyCollection<LotStock> lots, int userId, CancellationToken cancellationToken)
    {
        foreach (var change in CountLotNormalizer.Normalize(lots))
            await AddMoveAsync(line, change.LotId, change.QtyChange, change.UnitCost, userId, cancellationToken);
    }

    private Task AddMoveAsync(CountLine line, int lotId, int qty, decimal? cost, int userId, CancellationToken cancellationToken) =>
        unitOfWork.StockRepository.AddAsync(new StockMove { ProductId = line.ProductId, LotId = lotId, LocationId = line.LocationId,
            QtyChange = qty, UnitCost = cost, DocType = DocType.CountAdjust, CountLineId = line.Id, UserId = userId }, cancellationToken);

    private static HTTPResponseData<StockCountResponse?> Respond(StockCount count, string? role)
    {
        var reveal = role == UserRole.Owner && count.Status is StockCountStatus.Submitted or StockCountStatus.Approved;
        var response = new StockCountResponse(count.Id, count.Code, count.ScopeType, count.LocationId, count.CategoryId, count.Status, count.Note,
            count.CreatedBy, count.CreatedByNavigation.Name, count.CreatedAt, count.SubmittedAt, count.ApprovedAt,
            count.ApprovedByNavigation?.Name,
            [.. count.CountLines.OrderBy(l => l.Product.Name).ThenBy(l => l.LocationId).Select(l => new StockCountLineResponse(
                l.Id, l.ProductId, l.Product.Name, l.Product.ProductUnits.First(u => u.IsBase).Name, l.Product.TrackExpiry,
                l.LocationId, l.Location.Name, l.CountedQty, l.Note, reveal ? l.SystemQty : null,
                reveal ? l.MovesDuring : null, reveal ? l.Diff : null, reveal ? l.Reason : null,
                reveal ? l.AdjustUnitCost : null, reveal ? l.AdjustExpiryDate : null,
                [.. l.Product.ProductUnits.Where(u => u.IsActive).OrderBy(u => u.Factor).Select(u => new StockCountUnitResponse(u.Id, u.Name, u.Factor))]))]);
        return HTTPResponse.Success<StockCountResponse?>(response, InventoryResponseMessageDTO.CountLoaded);
    }

    private static string? Normalize(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();
    private static HTTPResponseData<StockCountResponse?> Fail(int status, string message) => HTTPResponse.Fail<StockCountResponse>(status, message);
}
