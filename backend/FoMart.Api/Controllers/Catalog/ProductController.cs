using System.Globalization;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Catalog;
using FoMart.Application.Services.Catalog;
using FoMart.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;

namespace FoMart.Api.Controllers;

[ApiController]
[Route("api/products")]
[ProducesResponseType(typeof(HTTPResponseData<object?>), StatusCodes.Status401Unauthorized)]
[ProducesResponseType(typeof(HTTPResponseData<object?>), StatusCodes.Status403Forbidden)]
public sealed class ProductController(ProductService productService) : ControllerBase
{
    // Tìm sản phẩm theo tên (không dấu) hoặc mã vạch, lọc nhóm hàng, trạng thái; có phân trang.
    [HttpGet]
    [ProducesResponseType(typeof(HTTPResponseData<PagedResult<ProductListItemResponse>?>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(HTTPResponseData<PagedResult<ProductListItemResponse>?>), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<HTTPResponseData<PagedResult<ProductListItemResponse>?>>> Search(
        [FromQuery] ProductSearchRequest request, CancellationToken cancellationToken)
    {
        var response = await productService.SearchAsync(request, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Lấy chi tiết sản phẩm: đơn vị, tồn theo vị trí.
    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<HTTPResponseData<ProductResponse?>>> GetById(int id, CancellationToken cancellationToken)
    {
        var response = await productService.GetByIdAsync(id, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Tra mã vạch (quét camera hoặc máy quét): trả sản phẩm và đơn vị mang mã đó.
    [HttpGet("barcode/{barcode}")]
    [ProducesResponseType(typeof(HTTPResponseData<ProductBarcodeResponse?>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductBarcodeResponse?>), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<HTTPResponseData<ProductBarcodeResponse?>>> GetByBarcode(string barcode, CancellationToken cancellationToken)
    {
        var response = await productService.GetByBarcodeAsync(barcode, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    [HttpGet("quick-buttons")]
    [Authorize(Roles = UserRole.Owner)]
    public async Task<ActionResult<HTTPResponseData<IReadOnlyList<QuickButton>?>>> Buttons(CancellationToken ct)
    {
        var response = await productService.ButtonsAsync(ct);
        return StatusCode(response.StatusCode, response);
    }

    [HttpPut("quick-buttons")]
    [Authorize(Roles = UserRole.Owner)]
    public async Task<ActionResult<HTTPResponseData<IReadOnlyList<QuickButton>?>>> Arrange(
        [FromBody] ButtonLayout layout, CancellationToken ct)
    {
        var response = await productService.ArrangeAsync(layout, ct);
        return StatusCode(response.StatusCode, response);
    }

    [HttpPost("quick")]
    public async Task<ActionResult<HTTPResponseData<ProductResponse?>>> Quick(
        [FromBody] CreateProductRequest request, CancellationToken cancellationToken)
    {
        if (GetCurrentUserId() is not { } userId) return UnauthorizedResponse();
        var response = await productService.CreateQuickAsync(request, userId, User.IsInRole(UserRole.Owner), cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    [HttpPost("{id:int}/approve-price")]
    [Authorize(Roles = UserRole.Owner)]
    public async Task<ActionResult<HTTPResponseData<ProductResponse?>>> ApprovePrice(
        int id, [FromBody] ApprovePriceRequest request, CancellationToken cancellationToken)
    {
        var response = await productService.ApprovePriceAsync(id, request, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Tạo sản phẩm kèm các đơn vị (đúng một đơn vị cơ sở).
    [HttpPost]
    [Authorize(Roles = UserRole.Owner)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<HTTPResponseData<ProductResponse?>>> Create(
        [FromBody] CreateProductRequest request, CancellationToken cancellationToken)
    {
        if (GetCurrentUserId() is not { } userId) return UnauthorizedResponse();

        var response = await productService.CreateAsync(request, userId, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Sửa thông tin chung; Status = inactive để ngừng bán.
    [HttpPut("{id:int}")]
    [Authorize(Roles = UserRole.Owner)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<HTTPResponseData<ProductResponse?>>> Update(
        int id, [FromBody] UpdateProductRequest request, CancellationToken cancellationToken)
    {
        var response = await productService.UpdateAsync(id, request, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Thêm một đơn vị (lốc, thùng...) cho sản phẩm.
    [HttpPost("{id:int}/units")]
    [Authorize(Roles = UserRole.Owner)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<HTTPResponseData<ProductResponse?>>> AddUnit(
        int id, [FromBody] AddProductUnitRequest request, CancellationToken cancellationToken)
    {
        if (GetCurrentUserId() is not { } userId) return UnauthorizedResponse();

        var response = await productService.AddUnitAsync(id, request, userId, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Sửa một đơn vị: tên, mã vạch, giá (ghi lịch sử giá), hệ số (khóa khi đã có giao dịch).
    [HttpPut("{id:int}/units/{unitId:int}")]
    [Authorize(Roles = UserRole.Owner)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(HTTPResponseData<ProductResponse?>), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<HTTPResponseData<ProductResponse?>>> UpdateUnit(
        int id, int unitId, [FromBody] UpdateProductUnitRequest request, CancellationToken cancellationToken)
    {
        if (GetCurrentUserId() is not { } userId) return UnauthorizedResponse();

        var response = await productService.UpdateUnitAsync(id, unitId, request, userId, cancellationToken);
        return StatusCode(response.StatusCode, response);
    }

    // Id người dùng hiện tại lấy từ claim "sub" của JWT; null nếu không có.
    private int? GetCurrentUserId() =>
        int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var id)
            ? id
            : null;

    private ObjectResult UnauthorizedResponse() =>
        StatusCode(StatusCodes.Status401Unauthorized,
            HTTPResponse.Fail<ProductResponse>(StatusCodes.Status401Unauthorized, CatalogResponseMessageDTO.Unauthorized));
}
