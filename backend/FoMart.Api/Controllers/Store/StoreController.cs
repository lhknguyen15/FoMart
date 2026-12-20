using System.Globalization;
using FoMart.Application.DTO;
using FoMart.Domain.Enums;
using FoMart.Application.DTO.Auth;
using Microsoft.IdentityModel.JsonWebTokens;
using FoMart.Application.DTO.Store;
using FoMart.Application.Services.Store;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FoMart.Api.Controllers;

[ApiController]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/stores")]
public sealed class StoreController(StoreService storeService) : ControllerBase
{
    [HttpGet("settings")]
    [Authorize(Roles = UserRole.Owner)]
    public async Task<ActionResult<HTTPResponseData<StoreSettingsResponse?>>> GetSettings(CancellationToken cancellationToken)
    {
        var result = await storeService.GetSettingsAsync(cancellationToken);
        return StatusCode(result.StatusCode, result);
    }

    [HttpPut("settings")]
    [Authorize(Roles = UserRole.Owner)]
    [ProducesResponseType(typeof(HTTPResponseData<StoreSettingsResponse?>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(HTTPResponseData<StoreSettingsResponse?>), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<HTTPResponseData<StoreSettingsResponse?>>> SaveSettings(
        [FromBody] SaveStoreSettingsRequest request, CancellationToken cancellationToken)
    {
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, CultureInfo.InvariantCulture, out var userId))
            return Unauthorized(HTTPResponse.Fail<object>(401, AuthResponseMessageDTO.Unauthorized));
        var result = await storeService.SaveSettingsAsync(request, userId, cancellationToken);
        return StatusCode(result.StatusCode, result);
    }

    // Lấy thông tin cửa hàng (tên, địa chỉ, đã có tài khoản VietQR chưa).
    [HttpGet]
    [AllowAnonymous] // màn hình đăng nhập cần hiện tên tiệm
    [ProducesResponseType(typeof(HTTPResponseData<StoreResponse?>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(HTTPResponseData<StoreResponse?>), StatusCodes.Status500InternalServerError)]
    public async Task<ActionResult<HTTPResponseData<StoreResponse?>>> GetStore(CancellationToken cancellationToken)
    {
        var response = await storeService.GetStoreAsync(cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Tài khoản nhận chuyển khoản để vẽ mã VietQR ở màn hình bán hàng (cần đăng nhập, cả nhân viên).
    [HttpGet("payment")]
    [ProducesResponseType(typeof(HTTPResponseData<StorePaymentResponse?>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(HTTPResponseData<StorePaymentResponse?>), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(HTTPResponseData<StorePaymentResponse?>), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<HTTPResponseData<StorePaymentResponse?>>> GetPayment(CancellationToken cancellationToken)
    {
        var response = await storeService.GetPaymentAsync(cancellationToken);
        return StatusCode(response.StatusCode, response);
    }
}
