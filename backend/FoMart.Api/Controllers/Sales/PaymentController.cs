using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Sales;
using FoMart.Application.Services.Sales;
using FoMart.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;

namespace FoMart.Api.Controllers;

[ApiController]
[Route("api/payments")]
public sealed class PaymentController(PaymentService service, SePayOptions options, TimeProvider clock) : ControllerBase
{
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        AllowDuplicateProperties = false };

    [HttpPost("sepay/webhook")]
    [AllowAnonymous]
    [RequestSizeLimit(32768)]
    public async Task<IActionResult> Receive(CancellationToken ct)
    {
        if (!Request.IsHttps && !(options.TestLoopback && HttpContext.Connection.RemoteIpAddress is { } ip && IPAddress.IsLoopback(ip)))
            return StatusCode(403);
        if (!options.Ready) return StatusCode(503);
        var stamp = Request.Headers["X-SePay-Timestamp"].ToString();
        var signature = Request.Headers["X-SePay-Signature"].ToString();
        var now = clock.GetUtcNow().ToUnixTimeSeconds();
        if (!long.TryParse(stamp, NumberStyles.None, CultureInfo.InvariantCulture, out var time) ||
            time < now - 300 || time > now + 300 || signature.Length != 71 ||
            !signature.StartsWith("sha256=", StringComparison.Ordinal)) return Unauthorized();

        using var buffer = new MemoryStream();
        await Request.Body.CopyToAsync(buffer, ct);
        var raw = buffer.ToArray();
        using var hmac = IncrementalHash.CreateHMAC(HashAlgorithmName.SHA256, Encoding.UTF8.GetBytes(options.Secret!));
        hmac.AppendData(Encoding.ASCII.GetBytes(stamp + "."));
        hmac.AppendData(raw);
        byte[] supplied;
        try { supplied = Convert.FromHexString(signature[7..]); }
        catch (FormatException) { return Unauthorized(); }
        if (!CryptographicOperations.FixedTimeEquals(hmac.GetHashAndReset(), supplied)) return Unauthorized();

        TransferNotification? input;
        try { input = JsonSerializer.Deserialize<TransferNotification>(raw, Json); }
        catch (JsonException) { return BadRequest(); }
        if (input == null) return BadRequest();
        try
        {
            int status = await service.ReceiveAsync(input, ct);
            return status == 200 ? Ok(new { success = true }) : StatusCode(status);
        }
        catch (Exception ex) when (ex is System.Data.Common.DbException or Microsoft.EntityFrameworkCore.DbUpdateException or TimeoutException)
        {
            return StatusCode(503);
        }
    }

    [HttpGet]
    [Authorize(Roles = UserRole.Owner)]
    public async Task<IActionResult> Search(CancellationToken ct, int page = 1, string? status = null)
    {
        if (page is < 1 or > 1000000) return BadRequest(HTTPResponse.Fail<object>(400, "Trang không hợp lệ."));
        return Ok(HTTPResponse.Success(await service.SearchAsync(page, status, ct), "Đối soát chuyển khoản"));
    }

    [HttpGet("updates")]
    [Authorize]
    public async Task<IActionResult> Updates(CancellationToken ct) =>
        Ok(HTTPResponse.Success(await service.UpdatesAsync(ct), "Trạng thái nhận tiền"));

    [HttpPost("{id:long}/assign")]
    [Authorize(Roles = UserRole.Owner)]
    public async Task<IActionResult> Assign(long id, AssignPaymentRequest input, CancellationToken ct)
    {
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, CultureInfo.InvariantCulture, out int actor))
            return Unauthorized();
        return await service.AssignAsync(id, input, actor, ct)
            ? Ok(HTTPResponse.Success(true, "Đã gán giao dịch."))
            : Conflict(HTTPResponse.Fail<object>(409, "Kiểm tra mã, số tiền và trạng thái mới nhất trước khi gán."));
    }
}
