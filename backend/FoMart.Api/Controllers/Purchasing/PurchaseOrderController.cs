using FoMart.Application.DTO;
using FoMart.Application.DTO.Purchasing;
using FoMart.Application.Services.Purchasing;
using FoMart.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Globalization;

namespace FoMart.Api.Controllers;

[ApiController]
[Route("api/purchase-orders")]
[Authorize(Roles = UserRole.Owner)]
public sealed class PurchaseOrderController(OrderSuggestionService suggestions, PurchaseOrderService orders) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<HTTPResponseData<PagedResult<PurchaseOrderSummary>?>>> Search(
        [FromQuery] int? supplierId, [FromQuery] string? status, [FromQuery] int page = 1,
        CancellationToken cancellationToken = default)
    {
        var response = await orders.SearchAsync(page, supplierId, status, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    [HttpGet("{id:int}")]
    public Task<ActionResult<HTTPResponseData<PurchaseOrderDetail?>>> Get(int id, CancellationToken cancellationToken) =>
        WithOwner(user => orders.GetAsync(id, null, user, cancellationToken));

    [HttpGet("requests/{requestId:guid}")]
    public Task<ActionResult<HTTPResponseData<PurchaseOrderDetail?>>> Lookup(Guid requestId, CancellationToken cancellationToken) =>
        WithOwner(user => orders.GetAsync(null, requestId, user, cancellationToken));

    [HttpPost]
    [ProducesResponseType(typeof(HTTPResponseData<PurchaseOrderDetail>), 201)]
    [ProducesResponseType(typeof(HTTPResponseData<PurchaseOrderDetail>), 200)]
    public Task<ActionResult<HTTPResponseData<PurchaseOrderDetail?>>> Create(
        [FromBody] CreatePurchaseOrderRequest request, CancellationToken cancellationToken) =>
        WithOwner(user => orders.CreateAsync(request, user, cancellationToken));

    private async Task<ActionResult<HTTPResponseData<PurchaseOrderDetail?>>> WithOwner(
        Func<int, Task<HTTPResponseData<PurchaseOrderDetail?>>> action)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var userId))
            return Unauthorized(HTTPResponse.Fail<PurchaseOrderDetail>(401, PurchasingResponseMessageDTO.Unauthorized));
        var result = await action(userId);
        return StatusCode(result.StatusCode, result);
    }

    [HttpGet("suggestions")]
    [ProducesResponseType(typeof(HTTPResponseData<OrderSuggestionResponse>), 200)]
    [ProducesResponseType(typeof(HTTPResponseData<object>), 400)]
    [ProducesResponseType(typeof(HTTPResponseData<object>), 401)]
    [ProducesResponseType(typeof(HTTPResponseData<object>), 403)]
    public async Task<IActionResult> GetSuggestions([FromQuery] int page = 1, CancellationToken cancellationToken = default)
    {
        var response = await suggestions.GetAsync(page, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }
}
