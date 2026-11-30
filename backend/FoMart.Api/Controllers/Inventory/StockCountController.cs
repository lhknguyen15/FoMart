using System.Globalization;
using System.IdentityModel.Tokens.Jwt;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Inventory;
using FoMart.Application.Services.Inventory;
using FoMart.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FoMart.Api.Controllers;

// UC-09, SC-13. Duyệt luôn kiểm quyền ở server, số hệ thống ẩn trong service.
[ApiController]
[Route("api/stock-counts")]
[ProducesResponseType(typeof(HTTPResponseData<object>), 400)]
[ProducesResponseType(typeof(HTTPResponseData<object>), 401)]
[ProducesResponseType(typeof(HTTPResponseData<object>), 403)]
[ProducesResponseType(typeof(HTTPResponseData<object>), 404)]
[ProducesResponseType(typeof(HTTPResponseData<object>), 409)]
public sealed class StockCountController(StockCountService service) : ControllerBase
{
    // Danh sách phiếu kiểm kê.
    [HttpGet]
    [ProducesResponseType(typeof(HTTPResponseData<PagedResult<StockCountListItemResponse>>), 200)]
    public async Task<IActionResult> Search([FromQuery] StockCountSearchRequest request, CancellationToken cancellationToken)
    {
        var response = await service.SearchAsync(request, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Chi tiết, ẩn số hệ thống khi đang đếm.
    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(HTTPResponseData<StockCountResponse>), 200)]
    public async Task<IActionResult> GetById(int id, CancellationToken cancellationToken)
    {
        var response = await service.GetByIdAsync(id, Role, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Tạo phiếu và snapshot tồn.
    [HttpPost]
    [ProducesResponseType(typeof(HTTPResponseData<StockCountResponse>), 201)]
    public async Task<IActionResult> Create(CreateStockCountRequest request, CancellationToken cancellationToken)
    {
        if (UserId is not { } userId) return UnauthorizedResponse();
        var response = await service.CreateAsync(request, userId, Role, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Ghi số đếm, hoặc thêm hàng ngoài danh sách ban đầu.
    [HttpPut("{id:int}/lines")]
    [ProducesResponseType(typeof(HTTPResponseData<StockCountResponse>), 200)]
    public async Task<IActionResult> SaveLine(int id, StockCountLineRequest request, CancellationToken cancellationToken)
    {
        if (UserId is not { } userId) return UnauthorizedResponse();
        var response = await service.SaveLineAsync(id, request, userId, Role, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Chốt số đếm và các biến động trong lúc kiểm.
    [HttpPost("{id:int}/submit")]
    [ProducesResponseType(typeof(HTTPResponseData<StockCountResponse>), 200)]
    public async Task<IActionResult> Submit(int id, SubmitStockCountRequest request, CancellationToken cancellationToken)
    {
        if (UserId is not { } userId) return UnauthorizedResponse();
        var response = await service.SubmitAsync(id, request, userId, Role, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Chủ tiệm duyệt và điều chỉnh tồn đúng một lần.
    [HttpPost("{id:int}/approve")]
    [Authorize(Roles = UserRole.Owner)]
    [ProducesResponseType(typeof(HTTPResponseData<StockCountResponse>), 200)]
    public async Task<IActionResult> Approve(int id, StockCountDecisionRequest request, CancellationToken cancellationToken)
    {
        if (UserId is not { } userId) return UnauthorizedResponse();
        var response = await service.ApproveAsync(id, request, userId, Role, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Bỏ phiếu chưa duyệt, giữ nguyên tồn.
    [HttpPost("{id:int}/cancel")]
    [ProducesResponseType(typeof(HTTPResponseData<StockCountResponse>), 200)]
    public async Task<IActionResult> Cancel(int id, CancellationToken cancellationToken)
    {
        if (UserId is not { } userId) return UnauthorizedResponse();
        var response = await service.CancelAsync(id, userId, Role, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    private int? UserId => int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value,
        NumberStyles.Integer, CultureInfo.InvariantCulture, out var id) ? id : null;
    private string? Role => User.FindFirst("role")?.Value;
    private ObjectResult UnauthorizedResponse() => StatusCode(401, HTTPResponse.Fail<object>(401, InventoryResponseMessageDTO.Unauthorized));
}
