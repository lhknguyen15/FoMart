using FoMart.Application.DTO;
using FoMart.Application.DTO.Purchasing;
using FoMart.Application.Services.Purchasing;
using FoMart.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FoMart.Api.Controllers;

[ApiController]
[Route("api/purchase-orders")]
[Authorize(Roles = UserRole.Owner)]
public sealed class PurchaseOrderController(OrderSuggestionService suggestions) : ControllerBase
{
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
