namespace FoMart.Application.DTO.Report;

public static class ReportResponseMessageDTO
{
    public const string LossLoaded = "Đã tải báo cáo tổn thất.";
    public const string InvalidLossOptions = "Chọn cách nhóm lý do, sản phẩm hoặc vị trí; trang từ 1 và 25 hoặc 50 nhóm mỗi trang.";
    public const string SlowMovingLoaded = "Lấy báo cáo hàng tồn lâu thành công.";
    public const string InvalidSlowMovingOptions = "Chọn số ngày từ 1 đến 365, trang từ 1 và 25 hoặc 50 sản phẩm mỗi trang.";
    public const string BestSellersLoaded = "Lấy báo cáo bán chạy thành công.";
    public const string InvalidBestSellersOptions = "Chọn xếp theo số lượng hoặc doanh thu và top 10, 20 hoặc 50 sản phẩm.";
    public const string GrossProfitLoaded = "Lấy báo cáo lãi gộp thành công.";
    public const string RevenueLoaded = "Lấy báo cáo doanh thu thành công.";
    public const string InvalidRevenueRange = "Chọn khoảng ngày hợp lệ: từ ngày không sau đến ngày, tối đa 366 ngày và không sau hôm nay.";
    public const string OverviewLoaded = "Lấy tổng quan hôm nay thành công.";
}
