namespace FoMart.Application.DTO.Report;

public static class ReportResponseMessageDTO
{
    public const string GrossProfitLoaded = "Lấy báo cáo lãi gộp thành công.";
    public const string RevenueLoaded = "Lấy báo cáo doanh thu thành công.";
    public const string InvalidRevenueRange = "Chọn khoảng ngày hợp lệ: từ ngày không sau đến ngày, tối đa 366 ngày và không sau hôm nay.";
    public const string OverviewLoaded = "Lấy tổng quan hôm nay thành công.";
}
