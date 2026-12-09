using System.Numerics;

namespace FoMart.Domain.Rules;

// RR-D4/spec6.5: quy tắc thuần, không phụ thuộc DTO, EF hoặc kiểu tiền decimal.
public static class RecordingRateRules
{
    // Trả tỷ lệ theo basis points, half-up một lần; mẫu số0 không có tỷ lệ.
    public static int? BasisPoints(BigInteger recorded,BigInteger unrecorded)
    {
        var total=recorded+unrecorded;
        return total.IsZero ? null : (int)((recorded*20000+total)/(2*total));
    }
}
