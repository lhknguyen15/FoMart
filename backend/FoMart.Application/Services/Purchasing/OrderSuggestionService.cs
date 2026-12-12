using System.Globalization;
using System.Numerics;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Purchasing;
using FoMart.Application.Interfaces.UnitOfWork;
using FoMart.Domain.Rules;

namespace FoMart.Application.Services.Purchasing;

public sealed class OrderSuggestionService(IUnitOfWork unitOfWork, TimeProvider timeProvider)
{
    private const int PageSize = 25;
    private static readonly TimeZoneInfo Vietnam = TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");

    public async Task<HTTPResponseData<OrderSuggestionResponse?>> GetAsync(int page, CancellationToken cancellationToken)
    {
        if (page < 1)
            return HTTPResponse.Fail<OrderSuggestionResponse>(400, PurchasingResponseMessageDTO.InvalidSuggestionPage);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(now, Vietnam));
        var from = today.AddDays(1 - OrderSuggestionRules.WindowDays);
        var start = TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue), Vietnam);
        var rows = await unitOfWork.OrderSuggestionRepository.ReadAsync(start, now,
            (page - 1L) * PageSize, PageSize, cancellationToken);
        var meta = rows[0];
        var items = rows.Where(r => r.ProductId.HasValue).Select(ToItem).ToArray();
        return HTTPResponse.Success(new OrderSuggestionResponse(from, today, now, meta.CoverDays, page,
            PageSize, meta.TotalCount, meta.SuggestedCount, items), PurchasingResponseMessageDTO.SuggestionsLoaded);
    }

    private static OrderSuggestionItem ToItem(OrderSuggestionRow row)
    {
        var sold = BigInteger.Parse(row.SoldBaseQty!, CultureInfo.InvariantCulture);
        var stock = BigInteger.Parse(row.Stock!, CultureInfo.InvariantCulture);
        var qty = row.Factor is int factor
            ? OrderSuggestionRules.SuggestedQty(sold, stock, row.CoverDays, factor) : null;
        var status = row.Factor is null ? "missing_unit" : qty is null ? "not_needed" : "suggested";
        return new(row.ProductId!.Value, row.ProductName!, row.SupplierId, row.SupplierName, row.SupplierStatus!,
            row.MinStock!.Value, row.Stock!, row.NeedsCount!.Value, row.BaseUnitName!, row.SoldBaseQty!,
            OrderSuggestionRules.DailyAverage(sold), OrderSuggestionRules.DaysLeft(sold, stock),
            row.UnitId, row.UnitName, row.Factor, row.UnitSource!, qty?.ToString(CultureInfo.InvariantCulture), status);
    }
}
