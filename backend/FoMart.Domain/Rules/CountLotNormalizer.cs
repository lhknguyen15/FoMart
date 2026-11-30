namespace FoMart.Domain.Rules;

// Điều chỉnh giữa các lô của cùng sản phẩm × vị trí, tổng luôn bằng 0 (ADR-0002: kiểm kê xử lý lô tạm).
public sealed record CountLotAdjustment(int LotId, int QtyChange, decimal? UnitCost);

public static class CountLotNormalizer
{
    // Bù lô âm bằng lô dương theo FEFO, không làm đổi tổng tồn hoặc ghi lại chứng từ quá khứ.
    public static IReadOnlyList<CountLotAdjustment> Normalize(IReadOnlyCollection<LotStock> lots)
    {
        ArgumentNullException.ThrowIfNull(lots);
        var working = lots.ToDictionary(l => l.LotId);
        var changes = new List<CountLotAdjustment>();
        foreach (var debt in lots.Where(l => l.Qty < 0).OrderBy(l => l.LotId))
        {
            var remaining = checked(-debt.Qty);
            var sources = working.Values.Where(l => l.Qty > 0).OrderBy(l => l.ExpiryDate is null)
                .ThenBy(l => l.ExpiryDate).ThenBy(l => l.ReceivedAt).ThenBy(l => l.LotId).ToList();
            foreach (var source in sources)
            {
                var take = Math.Min(remaining, source.Qty);
                changes.Add(new(debt.LotId, take, debt.UnitCost));
                changes.Add(new(source.LotId, -take, source.UnitCost));
                working[source.LotId] = source with { Qty = source.Qty - take };
                working[debt.LotId] = working[debt.LotId] with { Qty = working[debt.LotId].Qty + take };
                remaining -= take;
                if (remaining == 0) break;
            }
        }
        return changes;
    }
}
