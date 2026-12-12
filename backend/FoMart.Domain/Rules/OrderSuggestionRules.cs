using System.Globalization;
using System.Numerics;

namespace FoMart.Domain.Rules;

public static class OrderSuggestionRules
{
    public const int WindowDays = 14;

    public static BigInteger? SuggestedQty(BigInteger sold, BigInteger stock, int coverDays, int factor)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(factor);
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(coverDays);
        var deficit = sold * coverDays - stock * WindowDays;
        var pack = (BigInteger)factor * WindowDays;
        return deficit.Sign <= 0 ? null : (deficit + pack - 1) / pack;
    }

    public static string DailyAverage(BigInteger sold) => Ratio(sold, WindowDays);

    public static string? DaysLeft(BigInteger sold, BigInteger stock) =>
        sold.IsZero ? null : Ratio(BigInteger.Max(stock, 0) * WindowDays, sold);

    // Hai số lẻ, nửa lên. Chỉ dùng khi hiển thị.
    private static string Ratio(BigInteger numerator, BigInteger denominator)
    {
        var scaled = (numerator * 200 + denominator) / (2 * denominator);
        return string.Create(CultureInfo.InvariantCulture, $"{scaled / 100}.{scaled % 100:D2}");
    }
}
