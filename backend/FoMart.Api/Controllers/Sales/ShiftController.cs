using System.Globalization;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Sales;
using FoMart.Application.Services.Sales;
using FoMart.Domain.Enums;
using Microsoft.AspNetCore.Mvc;

namespace FoMart.Api.Controllers;

[ApiController]
[Route("api/shifts")]
public sealed class ShiftController(ShiftService service) : ControllerBase
{
    private async Task<IActionResult> Respond<T>(Func<int, bool, Task<HTTPResponseData<T?>>> action) where T : class
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var actor))
            return Unauthorized();
        var result = await action(actor, User.IsInRole(UserRole.Owner));
        return StatusCode(result.StatusCode, result);
    }

    [HttpGet]
    public Task<IActionResult> List(CancellationToken ct, bool all = false, bool active = false, int page = 1) =>
        Respond((actor, owner) => service.ListAsync(actor, owner, all, active, page, ct));

    [HttpGet("outside")]
    public Task<IActionResult> Outside(DateOnly date, CancellationToken ct) =>
        Respond((_, owner) => service.OutsideAsync(owner, date, ct));

    [HttpGet("{id:guid}")]
    public Task<IActionResult> Get(Guid id, CancellationToken ct) =>
        Respond((actor, owner) => service.GetAsync(id, actor, owner, ct));

    [HttpPost]
    public Task<IActionResult> Open(OpenShiftRequest request, CancellationToken ct) =>
        Respond((actor, _) => service.OpenAsync(request.Id, actor, ct));

    [HttpPost("{id:guid}/close")]
    public Task<IActionResult> Close(Guid id, CloseShiftRequest request, CancellationToken ct) =>
        Respond((actor, owner) => service.CloseAsync(id, request, actor, owner, ct));
}
