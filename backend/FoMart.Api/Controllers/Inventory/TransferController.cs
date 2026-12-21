using System.Globalization;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Inventory;
using FoMart.Application.Services.Inventory;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FoMart.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/transfers")]
public sealed class TransferController(TransferService service) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] TransferFilter filter, CancellationToken ct) =>
        Reply(await service.ListAsync(filter, ct));

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct) => Reply(await service.DetailAsync(id, ct));

    [HttpGet("suggestions")]
    public async Task<IActionResult> Suggestions(int fromLocationId, int toLocationId, [FromQuery] TransferFilter filter, CancellationToken ct) =>
        Reply(await service.SuggestAsync(fromLocationId, toLocationId, filter, ct));

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateTransferRequest input, CancellationToken ct)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, CultureInfo.InvariantCulture, out var userId)) return Unauthorized();
        return Reply(await service.CreateAsync(input, userId, ct));
    }

    private ObjectResult Reply<T>(HTTPResponseData<T> result) => StatusCode(result.StatusCode, result);
}
