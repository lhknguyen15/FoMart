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
    // Tổng quan cửa hàng hôm nay; nhân viên không được xem doanh thu toàn tiệm (UC-10).
    [HttpGet("overview")]
    [ProducesResponseType(typeof(HTTPResponseData<OverviewResponse>), 200)]
    public async Task<IActionResult> GetOverview(CancellationToken cancellationToken)
    {
        var response = await reportService.GetOverviewAsync(cancellationToken);
        return StatusCode(response.StatusCode, response);
    }
}
