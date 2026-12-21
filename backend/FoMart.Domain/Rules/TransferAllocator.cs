using FoMart.Domain.Enums;

namespace FoMart.Domain.Rules;

public sealed record TransferPick(int LocationId, LotStock Lot, int Qty);

public static class TransferAllocator
{
    // Lượng âm làm giảm khả dụng. Không rút từ lô tạm hay lô quá hạn.
    public static int Available(IEnumerable<LotStock> lots, DateOnly today) =>
        (int)Math.Clamp(lots.Where(l => l.Qty < 0 || Eligible(l, today)).Sum(l => (long)l.Qty), 0, int.MaxValue);

    private static bool Eligible(LotStock lot, DateOnly today) =>
        lot.Qty > 0 && lot.Kind != LotKind.Provisional && !FefoAllocator.IsExpired(lot, today);

    public static IEnumerable<TransferPick> Pick(IReadOnlyDictionary<int, IReadOnlyList<LotStock>> sources,
        int qty, bool trackExpiry, DateOnly today)
    {
        var limits = sources.ToDictionary(x => x.Key, x => Available(x.Value, today));
        var lots = sources.SelectMany(s => s.Value.Where(l => Eligible(l, today)).Select(l => (Location: s.Key, Lot: l)))
            .OrderBy(x => trackExpiry ? x.Lot.ExpiryDate ?? DateOnly.MaxValue : DateOnly.MinValue)
            .ThenBy(x => x.Lot.ReceivedAt).ThenBy(x => x.Lot.LotId).ThenBy(x => x.Location);
        foreach (var (location, lot) in lots)
        {
            if (qty <= 0) yield break;
            int take = Math.Min(qty, Math.Min(lot.Qty, limits[location]));
            if (take == 0) continue;
            yield return new TransferPick(location, lot, take);
            limits[location] -= take;
            qty -= take;
        }
    }
}
