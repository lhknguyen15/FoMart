using FoMart.Domain.Exceptions;

namespace FoMart.Domain.Rules;

// UC-09, BR-19: biến động được lấy bằng tồn hiện tại - snapshot, không dựa timestamp có thể trùng mili giây.
public static class CountDiffCalculator
{
    // Chênh lệch tại lúc gửi; NULL là chưa đếm, không tự đổi thành 0.
    public static int Calculate(int systemQty, int movesDuring, int countedQty) =>
        countedQty < 0 ? throw new BusinessRuleException("BR-19", "Số đếm không được âm.")
            : checked(countedQty - checked(systemQty + movesDuring));

    // Nguyên nhân phải khớp chiều chênh lệch (BR-13).
    public static bool ValidReason(int diff, string? reason) => diff == 0 ? reason is null
        : diff < 0 ? reason is "unrecorded_sale" or "loss" or "unknown" or "other"
        : reason is "unrecorded_receipt" or "undelivered_sale" or "other";
}
