using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Xunit;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
public sealed class OfflineSaleTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    private const string Sales = "/api/sales";
    private const string Offline = Sales + "/offline";
    private const string Catalog = Sales + "/offline-catalog";

    private sealed record Product(int Id, int Unit);

    [Fact]
    public async Task OwnerApproval_RequiresHistoryAndRecordsOnlyOneDecision()
    {
        var p = await Milk();
        var sale = Cash(p);
        sale["createdAt"] = DateTime.UtcNow.ToString("O", System.Globalization.CultureInfo.InvariantCulture);
        var path = Offline + "/approve";
        var review = new { sellerId = db.OwnerId, reason = "Đã kiểm tra giá lúc thu", sale };
        await db.SendAsync(path, HttpMethod.Post, review, 403, db.StaffToken);
        await db.SendAsync(path, HttpMethod.Post, review, 409);
        await db.SqlAsync($"UPDATE catalog.product_units SET sale_price=13000 WHERE id={p.Unit}");
        await db.SendAsync(Offline, HttpMethod.Post, sale, 409);
        sale["lines"]![0]!["expectedPrice"] = 9999;
        await db.SendAsync(path, HttpMethod.Post, review, 409);
        sale["lines"]![0]!["expectedPrice"] = 10000;
        await db.SqlAsync($"INSERT catalog.price_history(unit_id,old_price,new_price,changed_by) VALUES({p.Unit},10000,13000,{db.OwnerId})");
        sale["lines"]![0]!["expectedFactor"] = 2;
        await db.SendAsync(path, HttpMethod.Post, review, 409);
        sale["lines"]![0]!["expectedFactor"] = 1;
        var saved = await db.SendAsync(path, HttpMethod.Post, review, 201);
        Assert.Equal(80000, saved!["total"]!.GetValue<int>());
        await db.SendAsync(path, HttpMethod.Post, review, 200);
        await db.SqlAsync($"IF NOT EXISTS (SELECT 1 FROM sales.offline_approvals WHERE sale_id='{sale["id"]!.GetValue<Guid>()}' AND approved_by={db.OwnerId}) THROW 51001, 'Missing approval', 1;");
        await Stock(p, 0, 7);
    }
    [Fact]
    public async Task OwnerApproval_LockedSellerRemainsAuthor()
    {
        var p = await Milk();
        var sale = Cash(p);
        sale["createdAt"] = DateTime.UtcNow.ToString("O", System.Globalization.CultureInfo.InvariantCulture);
        var people = await db.SendAsync("/api/users?includeInactive=true");
        var sellerId = people!.AsArray().Single(u => u!["phone"]!.ToString() == "0900000002")!["id"]!.GetValue<int>();
        await db.SqlAsync($"UPDATE auth.users SET is_active=0 WHERE id={sellerId}");
        try
        {
            var review = new { sellerId, reason = "Đối chiếu tiền cuối ca", sale };
            var result = await db.SendAsync(Offline + "/approve", HttpMethod.Post, review, 201);
            Assert.Equal(sellerId, result!["createdBy"]!.GetValue<int>());
            await Stock(p, 0, 7);
        }
        finally { await db.SqlAsync($"UPDATE auth.users SET is_active=1 WHERE id={sellerId}"); }
    }

    private async Task<Product> Milk(bool expired = false)
    {
        var product = await db.SendAsync("/api/products", HttpMethod.Post, new
        {
            name = "Milk " + Guid.NewGuid(), trackExpiry = true,
            units = new[] { new { name = "box", factor = 1, isBase = true, isDefaultPurchase = true, salePrice = 10000 } }
        }, 201);
        var unit = product!["units"]![0]!["id"]!.GetValue<int>();
        foreach (var (locationId, qty, lotNo, days) in new[] { (1, 3, "K", 5), (2, 12, "W", 10) })
        {
            var line = new { unitId = unit, qty, lotNo, unitPrice = 8000,
                expiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(expired ? -days : days)) };
            var receipt = await db.SendAsync("/api/goods-receipts", HttpMethod.Post,
                new { locationId, lines = new[] { line } }, 201);
            await db.SendAsync($"/api/goods-receipts/{receipt!["id"]}/complete", HttpMethod.Post,
                new { confirmExpiryWarning = true });
        }
        return new(product["id"]!.GetValue<int>(), unit);
    }

    private async Task Stock(Product p, int shelf, int warehouse)
    {
        var stocks = (await db.SendAsync("/api/products/" + p.Id))!["stocks"]!.AsArray();
        int At(int id) => stocks.SingleOrDefault(s => s!["locationId"]!.GetValue<int>() == id)?["qty"]?.GetValue<int>() ?? 0;
        Assert.Equal(shelf, At(1));
        Assert.Equal(warehouse, At(2));
        Assert.Empty((await db.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }

    private static JsonObject Cash(Product p) => new()
    {
        ["id"] = Guid.CreateVersion7(), ["paymentMethod"] = "cash", ["cashGiven"] = 100000,
        ["locationId"] = 1, ["createdAt"] = DateTime.UtcNow.AddMinutes(-10).ToString("yyyy-MM-ddTHH:mm:ss.fffZ", System.Globalization.CultureInfo.InvariantCulture),
        ["lines"] = new JsonArray(new JsonObject { ["unitId"] = p.Unit, ["qty"] = 8,
            ["expectedPrice"] = 10000, ["expectedFactor"] = 1, ["checkedExpiry"] = true })
    };

    [Fact]
    public async Task A08_OnlineCashRetryStillWorks()
    {
        var body = new { id = Guid.CreateVersion7(), paymentMethod = "cash",
            lines = new[] { new { name = "Bag", qty = 2, unitPrice = 2000 } } };
        var saved = await db.SendAsync(Sales, HttpMethod.Post, body, 201);
        var replay = await db.SendAsync(Sales, HttpMethod.Post, body);
        Assert.Equal(4000, replay!["total"]!.GetValue<int>());
        Assert.Equal(saved!["code"]!.ToString(), replay["code"]!.ToString());
    }

    [Theory]
    [InlineData("qty")]
    [InlineData("price")]
    [InlineData("method")]
    [InlineData("cash")]
    [InlineData("name")]
    public async Task A02_OnlineLostResponseCannotAcknowledgeAnotherCart(string change)
    {
        var id = Guid.CreateVersion7();
        object Body(bool changed) => new
        {
            id, paymentMethod = changed && change == "method" ? "transfer" : "cash",
            cashGiven = changed && change == "cash" ? 10000 : (int?)null,
            lines = new[] { new { name = changed && change == "name" ? "Other" : "Bag",
                qty = changed && change == "qty" ? 3 : 2, unitPrice = changed && change == "price" ? 1000 : 2000 } }
        };
        await db.SendAsync(Sales, HttpMethod.Post, Body(false), 201);
        await db.SendAsync(Sales, HttpMethod.Post, Body(true), 409);
        Assert.Equal(4000, (await db.SendAsync(Sales + "/" + id))!["total"]!.GetValue<int>());
    }

    [Fact]
    public async Task A01_A02_ReplayAfterSuccessAndCancellation()
    {
        var milk = await Milk();
        var body = Cash(milk);
        var saved = await db.SendAsync(Offline, HttpMethod.Post, body, 201);
        var replay = await db.SendAsync(Offline, HttpMethod.Post, body);
        Assert.Equal(saved!["code"]!.ToString(), replay!["code"]!.ToString());
        Assert.Equal(80000, replay["total"]!.GetValue<int>());
        Assert.Equal(20000, replay["change"]!.GetValue<int>());
        Assert.Equal(64000, replay["costTotal"]!.GetValue<int>());
        Assert.Equal(16000, replay["grossProfit"]!.GetValue<int>());
        await Stock(milk, 0, 7);
        await db.SendAsync(Offline, HttpMethod.Post, body, 409, db.StaffToken);
        var changed = body.DeepClone();
        changed["lines"]![0]!["qty"] = 7;
        await db.SendAsync(Offline, HttpMethod.Post, changed, 409);
        await db.SendAsync($"{Sales}/{body["id"]!.GetValue<Guid>()}/cancel", HttpMethod.Post, new { reason = "Test reversal" });
        Assert.Equal("cancelled", (await db.SendAsync(Offline, HttpMethod.Post, body))!["status"]!.ToString());
        await Stock(milk, 8, 7);
    }

    [Fact]
    public async Task A01_PreciseClientTimestampCanBeReplayedAfterSqlRounding()
    {
        var body = Cash(await Milk());
        body["createdAt"] = DateTime.UtcNow.Date.AddDays(-1).AddTicks(9876);
        var first = await db.SendAsync(Offline, HttpMethod.Post, body, 201);
        var second = await db.SendAsync(Offline, HttpMethod.Post, body);
        Assert.Equal(first!["createdAt"]!.ToString(), second!["createdAt"]!.ToString());
    }

    [Fact]
    public async Task A01_ConcurrentReplayHasExactlyOneCreator()
    {
        var milk = await Milk();
        var body = Cash(milk);
        async Task<int> Post()
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, Offline) { Content = JsonContent.Create(body) };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", db.StaffToken);
            using var response = await db.Client.SendAsync(request);
            return (int)response.StatusCode;
        }
        var statuses = await Task.WhenAll(Post(), Post());
        Assert.Equal([200, 201], statuses.Order().ToArray());
        await Stock(milk, 0, 7);
    }

    [Fact]
    public async Task A03_F2_CaseAndUndeclaredLineOnlyDeductDeclaredStock()
    {
        var product = await db.SendAsync("/api/products", HttpMethod.Post, new
        {
            name = "Water " + Guid.NewGuid(), trackExpiry = false,
            units = new[] {
                new { name = "can", factor = 1, isBase = true, isDefaultPurchase = true, salePrice = 10000 },
                new { name = "case", factor = 24, isBase = false, isDefaultPurchase = false, salePrice = 216000 }
            }
        }, 201);
        var units = product!["units"]!.AsArray();
        int Unit(int factor) => units.Single(u => u!["factor"]!.GetValue<int>() == factor)!["id"]!.GetValue<int>();
        var water = new Product(product["id"]!.GetValue<int>(), Unit(24));
        var receipt = await db.SendAsync("/api/goods-receipts", HttpMethod.Post,
            new { locationId = 1, lines = new[] { new { unitId = Unit(1), qty = 30, unitPrice = 8000 } } }, 201);
        await db.SendAsync($"/api/goods-receipts/{receipt!["id"]}/complete", HttpMethod.Post, new { confirmExpiryWarning = true });
        await Stock(water, 30, 0);
        var body = Cash(water);
        body.Remove("cashGiven");
        body["lines"] = new JsonArray(
            new JsonObject { ["unitId"] = water.Unit, ["qty"] = 1, ["expectedPrice"] = 216000, ["expectedFactor"] = 24 },
            new JsonObject { ["name"] = "Bag", ["qty"] = 2, ["unitPrice"] = 2000 });
        var saved = await db.SendAsync(Offline, HttpMethod.Post, body, 201);
        Assert.Equal(220000, saved!["total"]!.GetValue<int>());
        Assert.Null(saved["costTotal"]);
        Assert.Null(saved["lines"]![1]!["costTotal"]);
        await Stock(water, 6, 0);
    }

    [Fact]
    public async Task A03_LateCashAfterOtherTillAllowsNegativeAndRequiresCount()
    {
        var milk = await Milk();
        var late = Cash(milk);
        await db.SendAsync(Sales, HttpMethod.Post, new { id = Guid.CreateVersion7(), paymentMethod = "cash",
            lines = new[] { new { unitId = milk.Unit, qty = 10 } } }, 201);
        var result = await db.SendAsync(Offline, HttpMethod.Post, late, 201, db.StaffToken);
        Assert.NotEmpty(result!["warnings"]!.AsArray());
        Assert.Null(result["costTotal"]);
        Assert.True((await db.SendAsync("/api/products/" + milk.Id))!["needsCount"]!.GetValue<bool>());
        await Stock(milk, -3, 0);
    }

    [Theory]
    [InlineData("price", 409)]
    [InlineData("inactive", 409)]
    [InlineData("location", 409)]
    [InlineData("factor", 409)]
    [InlineData("expired", 409)]
    [InlineData("unchecked", 400)]
    [InlineData("transfer", 400)]
    [InlineData("future", 400)]
    public async Task A04_A05_A08_RejectBeforeWriting(string reason, int status)
    {
        var milk = await Milk(reason == "expired");
        var body = Cash(milk);
        switch (reason)
        {
            case "price": await db.SqlAsync($"UPDATE catalog.product_units SET sale_price=12000 WHERE id={milk.Unit}"); break;
            case "inactive": await db.SqlAsync($"UPDATE catalog.product_units SET is_active=0 WHERE id={milk.Unit}"); break;
            case "location": body["locationId"] = 2; break;
            case "factor": body["lines"]![0]!["expectedFactor"] = 24; break;
            case "expired": body["lines"]![0]!["confirmExpired"] = true; break;
            case "unchecked": body["lines"]![0]!["checkedExpiry"] = false; break;
            case "transfer": body["paymentMethod"] = "transfer"; body.Remove("cashGiven"); break;
            case "future": body["createdAt"] = DateTime.UtcNow.AddMinutes(6); break;
        }
        await db.SendAsync(Offline, HttpMethod.Post, body, status);
        await db.SendAsync($"{Sales}/{body["id"]!.GetValue<Guid>()}", status: 404);
        await Stock(milk, 3, 12);
    }

    [Fact]
    public async Task A05_PaidAtUsesSaleTimeRatherThanArrival()
    {
        var body = Cash(await Milk());
        var beforeMidnight = DateTime.UtcNow.AddHours(7).Date.AddDays(-1).AddHours(16).AddMinutes(58);
        body["createdAt"] = beforeMidnight;
        var saved = await db.SendAsync(Offline, HttpMethod.Post, body, 201);
        Assert.True(saved!["isOffline"]!.GetValue<bool>());
        Assert.Equal(beforeMidnight, saved["createdAt"]!.GetValue<DateTime>());
        Assert.Equal(beforeMidnight, saved["paidAt"]!.GetValue<DateTime>());
        Assert.True(saved["syncedAt"]!.GetValue<DateTime>() > beforeMidnight.AddMinutes(2));
        var replay = await db.SendAsync(Offline, HttpMethod.Post, body);
        Assert.Equal(saved["syncedAt"]!.ToString(), replay!["syncedAt"]!.ToString());
    }

    [Fact]
    public async Task A06_RollbackBeforeRetry()
    {
        var milk = await Milk();
        var body = Cash(milk);
        await db.SqlAsync("CREATE TRIGGER sales.reject_offline ON sales.sale_lines AFTER INSERT AS THROW 51017,'Rollback test',1;");
        try { await db.SendAsync(Offline, HttpMethod.Post, body, 500); }
        finally { await db.SqlAsync("DROP TRIGGER sales.reject_offline"); }
        await Stock(milk, 3, 12);
        await db.SendAsync($"{Sales}/{body["id"]!.GetValue<Guid>()}", status: 404);
        await db.SendAsync(Offline, HttpMethod.Post, body, 201);
        await Stock(milk, 0, 7);
    }

    [Fact]
    public async Task A07_StaffCatalogOnlyContainsSaleData()
    {
        var milk = await Milk();
        var catalog = await db.SendAsync(Catalog, token: db.StaffToken);
        Assert.Equal(1, catalog!["locationId"]!.GetValue<int>());
        var row = catalog["items"]!.AsArray().Single(x => x!["unitId"]!.GetValue<int>() == milk.Unit)!;
        Assert.Equal(10000, row["salePrice"]!.GetValue<int>());
        Assert.True(row["trackExpiry"]!.GetValue<bool>());
        Assert.Equal(1, row["factor"]!.GetValue<int>());
        Assert.DoesNotMatch("(?i)cost|purchasePrice|accountNo|secret|token", catalog.ToJsonString());
    }

    [Fact]
    public async Task A07_AnonymousCashCannotBePosted()
    {
        await db.SendAsync(Catalog, status: 401, token: "");
        await db.SendAsync(Offline, HttpMethod.Post, Cash(await Milk()), 401, "");
    }
}
