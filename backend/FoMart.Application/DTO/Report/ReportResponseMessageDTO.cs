namespace FoMart.Application.DTO.Report;

public static class ReportResponseMessageDTO
{
    public const string BestSellersLoaded = "Lấy báo cáo bán chạy thành công.";
    public const string InvalidBestSellersOptions = "Chọn xếp theo số lượng hoặc doanh thu và top 10, 20 hoặc 50 sản phẩm.";
    public const string GrossProfitLoaded = "Lấy báo cáo lãi gộp thành công.";
    public const string RevenueLoaded = "Lấy báo cáo doanh thu thành công.";
    public const string InvalidRevenueRange = "Chọn khoảng ngày hợp lệ: từ ngày không sau đến ngày, tối đa 366 ngày và không sau hôm nay.";
    public const string OverviewLoaded = "Lấy tổng quan hôm nay thành công.";
}
