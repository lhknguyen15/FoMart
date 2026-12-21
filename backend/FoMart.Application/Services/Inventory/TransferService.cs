using System.Text.Json;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Inventory;
using FoMart.Application.Interfaces.UnitOfWork;
using FoMart.Domain.Entities;
using FoMart.Domain.Enums;
using FoMart.Domain.Rules;

namespace FoMart.Application.Services.Inventory;

public sealed class TransferService(IUnitOfWork work)
{
    private static DateOnly Today => DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));

    public async Task<HTTPResponseData<PagedResult<TransferResponse>?>> ListAsync(TransferFilter filter, CancellationToken ct) =>
        HTTPResponse.Success(await work.TransferRepository.ListAsync(filter, ct), "Lịch sử chuyển kho.");

    public async Task<HTTPResponseData<TransferResponse?>> DetailAsync(int id, CancellationToken ct)
    {
        var data = await work.TransferRepository.DetailAsync(id, ct);
        return data is null ? Fail(404, "Không tìm thấy phiếu chuyển.") : HTTPResponse.Success(data, "Phiếu chuyển kho.");
    }

    private static HTTPResponseData<TransferResponse?> Fail(int status, string message) =>
        HTTPResponse.Fail<TransferResponse>(status, message);

    private static (int Status, string Message)? CheckPair(IReadOnlyList<Location> locations, int from, int to)
    {
        if (from <= 0 || to <= 0 || from == to) return (400, "Chọn hai vị trí khác nhau.");
        var pair = locations.Where(l => l.Id == from || l.Id == to).ToList();
        if (pair.Count != 2) return (404, "Không tìm thấy vị trí.");
        if (pair.Any(l => !l.IsActive)) return (409, "Vị trí đã ngừng dùng.");
        return null;
    }

    public async Task<HTTPResponseData<PagedResult<TransferSuggestion>?>> SuggestAsync(
        int from, int to, TransferFilter filter, CancellationToken ct)
    {
        var locations = await work.TransferRepository.LocationsAsync(false, ct);
        if (CheckPair(locations, from, to) is { } error)
            return HTTPResponse.Fail<PagedResult<TransferSuggestion>>(error.Status, error.Message);
        PagedResult<TransferSuggestion> data =
            locations.Any(l => l.Id == from && l.Type == LocationType.Storage) &&
            locations.Any(l => l.Id == to && l.Type == LocationType.Shelf)
            ? await work.TransferRepository.SuggestionsAsync(from, to, Today, filter, ct)
            : new([], filter.Page, filter.PageSize, 0);
        return HTTPResponse.Success(data, "Gợi ý chuyển kho.");
    }

    public async Task<HTTPResponseData<TransferResponse?>> CreateAsync(CreateTransferRequest input, int userId, CancellationToken ct)
    {
        if (input.RequestId == Guid.Empty || input.Lines.Any(l => l is null))
            return Fail(400, "Thiếu mã yêu cầu hoặc dòng hàng.");
        int from = input.FromLocationId, to = input.ToLocationId;
        var body = JsonSerializer.Serialize(new { from, to, input.Note, lines = input.Lines.OrderBy(l => l.UnitId).ThenBy(l => l.Qty) });
        await using var write = await work.BeginWriteAsync(ct);
        await work.TransferRepository.LockRequestAsync(input.RequestId, ct);
        var existing = await work.TransferRepository.SingleOrDefaultAsync(t => t.RequestId == input.RequestId, ct);
        if (existing is not null)
            return existing.CreatedBy == userId && existing.RequestBody == body
                ? await DetailAsync(existing.Id, ct) : Fail(409, "Mã yêu cầu đã dùng cho phiếu khác.");

        var ids = input.Lines.Select(l => l.UnitId).Distinct().ToArray();
        var units = await work.ProductRepository.GetUnitsWithProductAsync(ids, ct);
        if (units.Count != ids.Length) return Fail(404, "Không tìm thấy đơn vị.");
        var products = units.Values.Select(u => u.ProductId).Distinct().Order().ToArray();
        await work.StockRepository.LockProductsAsync(products, ct);
        var locations = await work.TransferRepository.LocationsAsync(true, ct);
        if (CheckPair(locations, from, to) is { } error) return Fail(error.Status, error.Message);
        units = await work.ProductRepository.GetUnitsWithProductAsync(ids, ct);
        if (units.Count != ids.Length || units.Values.Any(u => !products.Contains(u.ProductId) || !u.IsActive || u.Product.Status == ProductStatus.Inactive))
            return Fail(409, "Sản phẩm hoặc đơn vị đã thay đổi. Kiểm tra lại phiếu.");

        var doc = new Transfer { RequestId = input.RequestId, RequestBody = body, FromLocationId = from,
            ToLocationId = to, CreatedBy = userId, CreatedAt = DateTime.UtcNow, Note = input.Note };
        var today = Today;
        var stocks = await work.StockRepository.GetLotStocksAsync(products, from, ct);
        var destination = await work.StockRepository.GetLotStocksAsync(products, to, ct);
        foreach (var group in input.Lines.GroupBy(l => units[l.UnitId].ProductId))
        {
            var product = units[group.First().UnitId].Product;
            var amount = group.Sum(l => (decimal)l.Qty * units[l.UnitId].Factor);
            if (amount > int.MaxValue) return Fail(400, $"Số lượng {product.Name} vượt giới hạn.");
            var qty = (int)amount;
            var lots = stocks.GetValueOrDefault(group.Key) ?? [];
            var available = TransferAllocator.Available(lots, today);
            if (available < qty) return Fail(409, $"{product.Name} cần {qty}, nơi đi chỉ có {available} đơn vị cơ sở.");
            var picks = TransferAllocator.Pick(new Dictionary<int, IReadOnlyList<LotStock>> { [from] = lots }, qty, product.TrackExpiry, today);
            foreach (var pick in picks)
            {
                int balance = destination.GetValueOrDefault(group.Key)?.FirstOrDefault(l => l.LotId == pick.Lot.LotId)?.Qty ?? 0;
                if (balance > int.MaxValue - pick.Qty) return Fail(400, "Tồn nơi đến vượt giới hạn.");
                AddPair(doc, group.Key, pick);
            }
        }
        await work.TransferRepository.AddAsync(doc, ct);
        await work.SaveChangesAsync(ct);
        var saved = await work.TransferRepository.DetailAsync(doc.Id, ct);
        await write.CommitAsync(ct);
        return HTTPResponse.Success(saved!, "Đã chuyển kho.", 201);
    }

    // BR-18. Chạy sau khóa sản phẩm, trong giao dịch của hóa đơn. Lưu cặp chuyển
    // trước để trigger cập nhật tồn theo lô cho bộ phân bổ bán hiện có.
    internal static async Task<bool> ReplenishAsync(IUnitOfWork work, Sale sale, int userId, int[] products,
        IReadOnlyDictionary<int, IReadOnlyList<LotStock>> shelf, DateOnly today, CancellationToken ct)
    {
        var need = sale.SaleLines.Where(l => l.ProductId.HasValue).GroupBy(l => l.ProductId!.Value)
            .Select(g => new { Id = g.Key, Qty = g.Sum(l => (long)l.BaseQty!.Value) -
                TransferAllocator.Available(shelf.GetValueOrDefault(g.Key) ?? [], today) })
            .Where(g => g.Qty > 0).ToList();
        if (need.Count == 0) return false;
        var locations = await work.TransferRepository.LocationsAsync(true, ct);
        var sources = locations.Where(l => l.IsActive && l.Type == LocationType.Storage && l.Id != sale.LocationId).ToList();
        if (sources.Count == 0) return false;
        var tracking = await work.TransferRepository.TrackingAsync(products, ct);
        var stock = new Dictionary<int, IReadOnlyDictionary<int, IReadOnlyList<LotStock>>>();
        foreach (var source in sources)
            stock[source.Id] = await work.StockRepository.GetLotStocksAsync(products, source.Id, ct);

        var docs = new Dictionary<int, Transfer>();
        foreach (var line in need)
        {
            var lots = stock.ToDictionary(s => s.Key, s => s.Value.GetValueOrDefault(line.Id) ?? []);
            foreach (var pick in TransferAllocator.Pick(lots, (int)Math.Min(line.Qty, int.MaxValue), tracking[line.Id], today))
            {
                if (!docs.TryGetValue(pick.LocationId, out var doc))
                {
                    doc = new Transfer { FromLocationId = pick.LocationId, ToLocationId = sale.LocationId,
                        CreatedBy = userId, CreatedAt = DateTime.UtcNow, SaleId = sale.Id, IsAuto = true };
                    docs.Add(pick.LocationId, doc);
                }
                AddPair(doc, line.Id, pick);
            }
        }
        foreach (var doc in docs.Values) await work.TransferRepository.AddAsync(doc, ct);
        if (docs.Count == 0) return false;
        await work.SaveChangesAsync(ct);
        return true;
    }

    private static void AddPair(Transfer doc, int productId, TransferPick pick)
    {
        var line = doc.TransferLines.FirstOrDefault(l => l.ProductId == productId);
        if (line is null)
        {
            line = new TransferLine { ProductId = productId };
            doc.TransferLines.Add(line);
        }
        line.BaseQty += pick.Qty;
        StockMove Move(int place, int qty, string type) => new()
        {
            ProductId = productId, LotId = pick.Lot.LotId, LocationId = place, UnitCost = pick.Lot.UnitCost,
            QtyChange = qty, DocType = type, UserId = doc.CreatedBy, CreatedAt = doc.CreatedAt
        };
        line.StockMoves.Add(Move(doc.FromLocationId, -pick.Qty, DocType.TransferOut));
        line.StockMoves.Add(Move(doc.ToLocationId, pick.Qty, DocType.TransferIn));
    }
}
