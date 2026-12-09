using FoMart.Application.DTO;
using FoMart.Application.DTO.Report;
using FoMart.Application.Services.Report;
using FoMart.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FoMart.Api.Controllers;

[ApiController]
[Route("api/reports")]
[Authorize(Roles = UserRole.Owner)]
[ProducesResponseType(typeof(HTTPResponseData<object>), 401)]
[ProducesResponseType(typeof(HTTPResponseData<object>), 403)]
public sealed class ReportController(ReportService reportService) : ControllerBase
{
    // UC-10/spec6.5: ước tính từ tiền nhận và chênh lệch kiểm kê đã duyệt, chỉ owner.
    [HttpGet("recording-rate")]
    [ProducesResponseType(typeof(HTTPResponseData<RecordingRateReportResponse>),200)]
    [ProducesResponseType(typeof(HTTPResponseData<object>),400)]
    public async Task<IActionResult> GetRecordingRate([FromQuery] RecordingRateSearchRequest request,CancellationToken cancellationToken)
    {
        var response=await reportService.GetRecordingRateAsync(request,cancellationToken);
        return StatusCode(response.StatusCode,response);
    }
    // UC-10: tổn thất theo ngày duyệt, chỉ owner, tách thiếu vốn và thiếu căn cứ lịch sử.
    [HttpGet("loss")]
    [ProducesResponseType(typeof(HTTPResponseData<LossReportResponse>),200)]
    [ProducesResponseType(typeof(HTTPResponseData<object>),400)]
    public async Task<IActionResult> GetLoss([FromQuery] LossSearchRequest request,CancellationToken cancellationToken)
    {
        var response=await reportService.GetLossAsync(request,cancellationToken);
        return StatusCode(response.StatusCode,response);
    }
    // UC-10/SC-14: giá vốn tồn hiện tại, đầy đủ hoặc phần biết vốn, chỉ owner.
    [HttpGet("inventory-value")]
    [ProducesResponseType(typeof(HTTPResponseData<InventoryValueReportResponse>), 200)]
    [ProducesResponseType(typeof(HTTPResponseData<object>), 400)]
    public async Task<IActionResult> GetInventoryValue([FromQuery] InventoryValueSearchRequest request, CancellationToken cancellationToken)
    {
        var response = await reportService.GetInventoryValueAsync(request, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }
    // UC-10/SC-14: sản phẩm còn tồn ròng dương, không bán trong N ngày Việt Nam.
    [HttpGet("slow-moving")]
    [ProducesResponseType(typeof(HTTPResponseData<SlowMovingReportResponse>), 200)]
    [ProducesResponseType(typeof(HTTPResponseData<object>), 400)]
    public async Task<IActionResult> GetSlowMoving([FromQuery] SlowMovingSearchRequest request, CancellationToken cancellationToken)
    {
        var response = await reportService.GetSlowMovingAsync(request, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }
    // UC-10/SC-14: chủ tiệm xem sản phẩm bán chạy trong khoảng ngày nhận tiền.
    [HttpGet("best-sellers")]
    [ProducesResponseType(typeof(HTTPResponseData<BestSellersReportResponse>), 200)]
    [ProducesResponseType(typeof(HTTPResponseData<object>), 400)]
    public async Task<IActionResult> GetBestSellers([FromQuery] BestSellersSearchRequest request, CancellationToken cancellationToken)
    {
        var response = await reportService.GetBestSellersAsync(request, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }
    // Lãi gộp chỉ chủ tiệm, tách rõ phần vốn chưa biết (BR-08).
    [HttpGet("gross-profit")]
    [ProducesResponseType(typeof(HTTPResponseData<GrossProfitReportResponse>),200)]
    [ProducesResponseType(typeof(HTTPResponseData<object>),400)]
    public async Task<IActionResult> GetGrossProfit([FromQuery] RevenueSearchRequest request, CancellationToken cancellationToken)
    {
        var response=await reportService.GetGrossProfitAsync(request,cancellationToken);
        return StatusCode(response.StatusCode,response);
    }
    // Doanh thu trong khoảng ngày, chỉ chủ tiệm; nhân viên là người lập hóa đơn.
    [HttpGet("revenue")]
    [ProducesResponseType(typeof(HTTPResponseData<RevenueReportResponse>), 200)]
    [ProducesResponseType(typeof(HTTPResponseData<object>), 400)]
    public async Task<IActionResult> GetRevenue([FromQuery] RevenueSearchRequest request, CancellationToken cancellationToken)
    {
        var response = await reportService.GetRevenueAsync(request, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Tổng quan cửa hàng hôm nay; nhân viên không được xem doanh thu toàn tiệm (UC-10).
    [HttpGet("overview")]
    [ProducesResponseType(typeof(HTTPResponseData<OverviewResponse>), 200)]
    public async Task<IActionResult> GetOverview(CancellationToken cancellationToken)
    {
        var response = await reportService.GetOverviewAsync(cancellationToken);
        return StatusCode(response.StatusCode, response);
    }
}
