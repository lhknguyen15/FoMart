using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

// Expected tính độc lập từ kế hoạch 0c984d6; test không tham chiếu DTO/service lãi gộp.
public sealed class GrossProfitTests(GrossProfitFixture f) : IClassFixture<GrossProfitFixture>
{
    private static readonly string[] ExpectedBucketKinds = ["uncategorized", "undeclared"];
    private const string Url = "/api/reports/gross-profit?from=2026-11-29&to=2026-11-30";
    private async Task<JsonNode> Report(string? url = null) => (await f.SendAsync(url ?? Url))!;
    private static long N(JsonNode node, string field) => node[field]!.GetValue<long>();
    private static void Totals(JsonNode t, long revenue, long knownRevenue, long unknownRevenue, int unknownLines, long cost, long profit, int invoices, int lines)
    {
        Assert.Equal(revenue, N(t, "revenue")); Assert.Equal(knownRevenue, N(t, "knownRevenue")); Assert.Equal(unknownRevenue, N(t, "unknownRevenue"));
        Assert.Equal(unknownLines, N(t, "unknownLineCount")); Assert.Equal(cost, N(t, "knownCost")); Assert.Equal(profit, N(t, "knownProfit"));
        Assert.Equal(invoices, N(t, "paidCount")); Assert.Equal(lines, N(t, "lineCount")); Assert.Equal(unknownLines == 0, t["isComplete"]!.GetValue<bool>());
        if (unknownLines == 0) { Assert.Equal(cost, N(t, "cost")); Assert.Equal(profit, N(t, "profit")); }
        else { Assert.Null(t["cost"]); Assert.Null(t["profit"]); }
    }
    [Fact] public Task GP01_Anonymous() => f.SendAsync(Url, status: 401, token: "");
    [Fact] public async Task GP02_StaffEvenWithPurchaseCostVisibility()
    { await f.SqlAsync("UPDATE core.stores SET staff_can_see_cost=1;"); await f.SendAsync(Url, status: 403, token: f.StaffToken); }
    [Fact] public async Task GP03_F1()
    {
        await f.F1Async(); var r = await Report(); Totals(r["summary"]!, 61000, 41000, 20000, 2, 33000, 8000, 7, 7);
        Assert.Equal(6, r["products"]!.AsArray().Count); Assert.Equal(4, r["categories"]!.AsArray().Count);
        var categories = r["categories"]!.AsArray();
        Totals(categories.Single(x => x!["name"]!.GetValue<string>() == "Đồ uống")!["totals"]!, 31000, 31000, 0, 0, 19000, 12000, 3, 3);
        Totals(categories.Single(x => x!["name"]!.GetValue<string>() == "Thực phẩm")!["totals"]!, 15000, 0, 15000, 1, 2000, -2000, 2, 2);
        Assert.EndsWith("Z", r["updatedAt"]!.GetValue<string>());
    }
    [Fact] public async Task GP04_Complete() { await f.ResetAsync(); await f.LineAsync("A",20000,12000); await f.LineAsync("A",10000,7000); Totals((await Report())["summary"]!,30000,30000,0,0,19000,11000,2,2); }
    [Fact] public async Task GP05_Unknown() { await f.ResetAsync(); await f.LineAsync("B",15000,null); await f.LineAsync(null,5000,null); Totals((await Report())["summary"]!,20000,0,20000,2,0,0,2,2); }
    [Fact] public async Task GP06_ZeroCost() { await f.ResetAsync(); await f.LineAsync("E",1000,0); Totals((await Report())["summary"]!,1000,1000,0,0,0,1000,1,1); }
    [Fact] public async Task GP07_Loss() { await f.ResetAsync(); await f.LineAsync("C",10000,12000); await f.LineAsync("D",0,2000); Totals((await Report())["summary"]!,10000,10000,0,0,14000,-4000,2,2); }
    [Fact] public async Task GP08_ZeroRevenueUnknown() { await f.ResetAsync(); await f.LineAsync("B",0,null); Totals((await Report())["summary"]!,0,0,0,1,0,0,1,1); }
    [Fact] public async Task GP09_MultipleLotsSnapshot()
    {
        await f.ResetAsync();
        var product = await f.SendAsync("/api/products",HttpMethod.Post,new {name="GP two lots",units=new[]{new{name="chai",factor=1,salePrice=10000,isBase=true,isDefaultPurchase=true}}},201);
        var unit=product!["units"]![0]!["id"]!.GetValue<int>();
        for(var i=0;i<2;i++)
        { var receipt=await f.SendAsync("/api/goods-receipts",HttpMethod.Post,new {locationId=1,lines=new[]{new{unitId=unit,qty=1,unitPrice=3000+i*1000}}},201); await f.SendAsync($"/api/goods-receipts/{receipt!["id"]}/complete",HttpMethod.Post,new{confirmExpiryWarning=true}); }
        await f.SqlAsync($"UPDATE catalog.product_units SET sale_price=5000 WHERE id={unit};");
        var sale=await f.SendAsync("/api/sales",HttpMethod.Post,new{id=Guid.CreateVersion7(),paymentMethod="cash",lines=new[]{new{unitId=unit,qty=2}}},201);
        await f.SqlAsync($"UPDATE sales.sales SET paid_at='2026-11-29T10:00:00' WHERE id='{sale!["id"]}';");
        // Hai đơn vị bán tổng 10.000, hai lô tổng vốn 7.000: không nhân doanh thu bởi join lô.
        Totals((await Report())["summary"]!,10000,10000,0,0,7000,3000,1,1);
    }
    private async Task<JsonNode> ProductAsync(string name, long price)
        => (await f.SendAsync("/api/products", HttpMethod.Post, new { name, units = new[] { new { name = "chai", factor = 1, salePrice = price, isBase = true, isDefaultPurchase = true } } }, 201))!;
    private async Task ReceiveAsync(int unit, int qty, long cost)
    {
        var receipt = await f.SendAsync("/api/goods-receipts", HttpMethod.Post, new { locationId = 1, lines = new[] { new { unitId = unit, qty, unitPrice = cost } } }, 201);
        await f.SendAsync($"/api/goods-receipts/{receipt!["id"]}/complete", HttpMethod.Post, new { confirmExpiryWarning = true });
    }
    private async Task<JsonNode> SellAsync(int unit, int qty)
    {
        var sale = (await f.SendAsync("/api/sales", HttpMethod.Post, new { id = Guid.CreateVersion7(), paymentMethod = "cash", lines = new[] { new { unitId = unit, qty } } }, 201))!;
        await f.SqlAsync($"UPDATE sales.sales SET paid_at='2026-11-29T10:00:00' WHERE id='{sale["id"]}';");
        return (await f.SendAsync($"/api/sales/{sale["id"]}"))!;
    }
    [Fact] public async Task GP10_PartialLineUnknown()
    {
        await f.ResetAsync();
        var product = await ProductAsync("GP mixed allocation", 5000);
        var unit = product["units"]![0]!["id"]!.GetValue<int>();
        // Bán khi chưa có lô, nhập bù rồi kiểm kê đối soát, sau đó hủy hóa đơn cũ:
        // trả lại 1 đơn vị vào lô tạm bên cạnh 1 đơn vị lô thật còn tồn dương.
        // Chỉ bán quá tồn lô thật sẽ trừ âm lô thật theo BR-01, không tạo phần thiếu vốn.
        var initialSale = await SellAsync(unit, 1);
        await ReceiveAsync(unit, 2, 3000);
        var count = await f.SendAsync("/api/stock-counts", HttpMethod.Post, new { scopeType = "location", locationId = 1 }, 201);
        var countId = count!["id"]!.GetValue<int>();
        await f.SendAsync($"/api/stock-counts/{countId}/lines", HttpMethod.Put, new { productId = N(product, "id"), locationId = 1, countedQty = 1 });
        var reconciled = await f.SendAsync($"/api/stock-counts/{countId}/submit", HttpMethod.Post, new { skipUncounted = true });
        Assert.Equal("approved", reconciled!["status"]!.GetValue<string>());
        await f.SendAsync($"/api/sales/{initialSale["id"]}/cancel", HttpMethod.Post, new { reason = "Return after reconciliation" });
        var sale = await SellAsync(unit, 2);
        var line = sale["lines"]![0]!;
        Assert.Null(line["costTotal"]);
        var lots = line["lots"]!.AsArray();
        Assert.Equal(2, lots.Count);
        Assert.Contains(lots, lot => lot!["unitCost"] is null && N(lot, "qty") == 1);
        Assert.Contains(lots, lot => lot!["unitCost"]?.GetValue<decimal>() == 3000 && N(lot, "qty") == 1);
        Totals((await Report())["summary"]!,10000,0,10000,1,0,0,1,1);
    }
    [Fact] public async Task GP11_SnapshotsStay()
    {
        await f.ResetAsync();
        var known = await ProductAsync("GP historical known", 10000);
        var unknown = await ProductAsync("GP historical unknown", 10000);
        var knownUnit = known["units"]![0]!["id"]!.GetValue<int>();
        var unknownUnit = unknown["units"]![0]!["id"]!.GetValue<int>();
        await ReceiveAsync(knownUnit, 1, 7000);
        var knownSale = await SellAsync(knownUnit, 1);
        var unknownSale = await SellAsync(unknownUnit, 1);
        await f.SqlAsync($"UPDATE catalog.product_units SET sale_price=999999 WHERE id={knownUnit};");
        await ReceiveAsync(knownUnit, 1, 9000);
        await ReceiveAsync(unknownUnit, 2, 9000);
        var count = await f.SendAsync("/api/stock-counts", HttpMethod.Post, new { scopeType = "location", locationId = 1 }, 201);
        var countId = count!["id"]!.GetValue<int>();
        var productId = known["id"]!.GetValue<int>();
        await f.SendAsync($"/api/stock-counts/{countId}/lines", HttpMethod.Put, new { productId, locationId = 1, countedQty = 2 });
        var submitted = await f.SendAsync($"/api/stock-counts/{countId}/submit", HttpMethod.Post, new { skipUncounted = true });
        var countedLine = submitted!["lines"]!.AsArray().Single(line => N(line!, "productId") == productId)!;
        Assert.Equal(1, N(countedLine, "diff"));
        await f.SendAsync($"/api/stock-counts/{countId}/approve", HttpMethod.Post, new { lines = new[] { new { lineId = N(countedLine, "id"), reason = "other", adjustUnitCost = 11000 } } });
        var historicalKnown = await f.SendAsync($"/api/sales/{knownSale["id"]}");
        var historicalUnknown = await f.SendAsync($"/api/sales/{unknownSale["id"]}");
        Assert.Equal(7000, N(historicalKnown!["lines"]![0]!, "costTotal"));
        Assert.Null(historicalUnknown!["lines"]![0]!["costTotal"]);
        Totals((await Report())["summary"]!,20000,10000,10000,1,7000,3000,2,2);
        Assert.Empty((await f.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }
    [Fact] public async Task GP12_RoundingR()
    { await f.ResetAsync(); var id=await f.LineAsync("R1",1,.5m); await f.LineAsync("R2",1,.5m,saleId:id); var r=await Report(); Totals(r["summary"]!,2,2,0,0,1,1,1,2); Assert.All(r["products"]!.AsArray(),p=>{Assert.Equal(1,N(p!["totals"]!,"cost"));Assert.Equal(0,N(p["totals"]!,"profit"));}); Assert.Equal(-1,N(r["productAdjustment"]!,"cost"));Assert.Equal(1,N(r["productAdjustment"]!,"profit"));Assert.Equal(0,N(r["categoryAdjustment"]!,"cost")); }
    [Fact] public async Task GP13_HalfAway() { await f.ResetAsync(); await f.LineAsync("A",1,1.5m); Totals((await Report())["summary"]!,1,1,0,0,2,-1,1,1); }
    [Fact] public async Task GP14_TenderAndIdempotentConfirm()
    {
        await f.ResetAsync(); await f.LineAsync("A",10000,7000,method:"cash"); var id=await f.LineAsync("A",10000,7000,method:"transfer");
        await f.SendAsync($"/api/sales/{id}/confirm-payment",HttpMethod.Post,new{},409); await f.SendAsync($"/api/sales/{id}/confirm-payment",HttpMethod.Post,new{},409);
        Totals((await Report())["summary"]!,20000,20000,0,0,14000,6000,2,2);
    }
    [Fact] public async Task GP15_PaidNotCreated() { await f.ResetAsync(); await f.LineAsync("A",10000,7000); Assert.Equal(10000,N((await Report())["summary"]!,"revenue")); Assert.Equal(0,N((await Report("/api/reports/gross-profit?from=2026-11-28&to=2026-11-28"))["summary"]!,"revenue")); }
    [Fact] public async Task GP16_InclusiveStart() { await f.ResetAsync(); await f.LineAsync("A",10,7,"2026-11-28T17:00:00.000"); Assert.Equal(10,N((await Report())["summary"]!,"revenue")); }
    [Fact] public async Task GP17_ExclusiveEnd() { await f.ResetAsync(); await f.LineAsync("A",10,7,"2026-11-28T16:59:59.999");await f.LineAsync("A",20,7,"2026-11-30T17:00:00.000");await f.LineAsync("A",30,7,"2026-11-30T16:59:59.999");Assert.Equal(30,N((await Report())["summary"]!,"revenue")); }
    [Fact] public async Task GP18_States() { await f.ResetAsync(); await f.LineAsync("A",10,7,status:"pending_payment");await f.LineAsync("A",20,7,status:"cancelled"); Totals((await Report())["summary"]!,0,0,0,0,0,0,0,0); }
    [Fact] public async Task GP19_CancelLater() { await f.ResetAsync();var id=await f.LineAsync(null,10000,null);await f.SendAsync($"/api/sales/{id}/cancel",HttpMethod.Post,new{reason="test cancellation"});Assert.Equal(0,N((await Report())["summary"]!,"revenue")); }
    [Fact] public async Task GP20_Empty() { await f.ResetAsync();var r=await Report();Totals(r["summary"]!,0,0,0,0,0,0,0,0);Assert.Empty(r["products"]!.AsArray());Assert.Empty(r["categories"]!.AsArray()); }
    [Theory]
    [InlineData("")][InlineData("?from=2026-11-29")][InlineData("?from=2026-02-30&to=2026-11-29")][InlineData("?from=2026-11-30&to=2026-11-29")][InlineData("?from=9999-12-31&to=9999-12-31")]
    public Task GP21_InvalidRange(string query) => f.SendAsync("/api/reports/gross-profit"+query,status:400);
    [Fact] public async Task GP22_RangeLimit()
    { var today=DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow,TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh"))); await Report($"/api/reports/gross-profit?from={today.AddDays(-365):yyyy-MM-dd}&to={today:yyyy-MM-dd}");await f.SendAsync($"/api/reports/gross-profit?from={today.AddDays(-366):yyyy-MM-dd}&to={today:yyyy-MM-dd}",status:400); }
    [Fact] public async Task GP23_BigInt() { await f.ResetAsync();await f.LineAsync("A",3000000000,2000000000);Totals((await Report())["summary"]!,3000000000,3000000000,0,0,2000000000,1000000000,1,1); }
    [Fact] public async Task GP24_DuplicateNames()
    { await f.ResetAsync();await f.LineAsync("R1",1,0);await f.LineAsync("R2",2,0);await f.SqlAsync($"UPDATE catalog.products SET name=N'GP same' WHERE id IN ({f.Products["R1"]},{f.Products["R2"]});"); Assert.Equal(2,(await Report())["products"]!.AsArray().Count); }
    [Fact] public async Task GP25_CurrentMetadata()
    { await f.ResetAsync();await f.LineAsync("A",10,7);await f.SqlAsync($"UPDATE catalog.products SET status='inactive',name=N'GP renamed',category_id=NULL WHERE id={f.Products["A"]};");var r=await Report();Assert.Equal("GP renamed",r["products"]![0]!["name"]!.GetValue<string>());Assert.Equal("uncategorized",r["categories"]![0]!["kind"]!.GetValue<string>()); await f.SqlAsync($"UPDATE catalog.products SET status='active',name=N'GP A',category_id=(SELECT id FROM catalog.categories WHERE name=N'Đồ uống') WHERE id={f.Products["A"]};"); }
    [Fact] public async Task GP26_Buckets() { await f.ResetAsync();await f.LineAsync("C",10,7);await f.LineAsync(null,10,null);var r=await Report();Assert.Equal(ExpectedBucketKinds,r["categories"]!.AsArray().Select(x=>x!["kind"]!.GetValue<string>()).Order().ToArray()); }
    [Fact] public async Task GP27_RevenueAgrees() { await f.F1Async();var r=await Report();var revenue=await f.SendAsync("/api/reports/revenue?from=2026-11-29&to=2026-11-30");Assert.Equal(N(revenue!["summary"]!,"revenue"),N(r["summary"]!,"revenue"));Assert.Equal(7,N(r["summary"]!,"paidCount")); }
    [Fact] public async Task GP28_DistinctInvoices() { await f.ResetAsync();var id=await f.LineAsync("A",10,7);await f.LineAsync("C",20,12,saleId:id);Totals((await Report())["summary"]!,30,30,0,0,19,11,1,2); }
    [Fact] public async Task GP29_Reconcile()
    { await f.F1Async();var r=await Report();foreach(var kind in new[]{"products","categories"}){Assert.Equal(N(r["summary"]!,"revenue"),r[kind]!.AsArray().Sum(x=>N(x!["totals"]!,"revenue")));Assert.Equal(N(r["summary"]!,"knownCost"),r[kind]!.AsArray().Sum(x=>N(x!["totals"]!,"knownCost"))+N(r[kind=="products"?"productAdjustment":"categoryAdjustment"]!,"cost"));} }
    [Fact] public async Task GP30_ControlledUncommittedCancellation()
    {
        await f.ResetAsync();var id=await f.LineAsync("A",10,7);
        await using var connection=new SqlConnection(f.ConnectionString);await connection.OpenAsync();await using var tx=(SqlTransaction)await connection.BeginTransactionAsync();
        await using(var cmd=new SqlCommand($"UPDATE sales.sales SET status='cancelled',cancelled_by={f.OwnerId},cancelled_at=SYSUTCDATETIME(),cancel_reason=N'Test barrier' WHERE id='{id}'",connection,tx)) await cmd.ExecuteNonQueryAsync();
        var before=await Report();Totals(before["summary"]!,10,10,0,0,7,3,1,1);
        Totals(Assert.Single(before["products"]!.AsArray())!["totals"]!,10,10,0,0,7,3,1,1);
        Totals(Assert.Single(before["categories"]!.AsArray())!["totals"]!,10,10,0,0,7,3,1,1);
        await tx.CommitAsync();var after=await Report();Totals(after["summary"]!,0,0,0,0,0,0,0,0);
        Assert.Empty(after["products"]!.AsArray()); Assert.Empty(after["categories"]!.AsArray());
        foreach (var adjustment in new[] { "productAdjustment", "categoryAdjustment" })
        {
            Assert.Equal(0, N(before[adjustment]!, "cost")); Assert.Equal(0, N(before[adjustment]!, "profit"));
            Assert.Equal(0, N(after[adjustment]!, "cost")); Assert.Equal(0, N(after[adjustment]!, "profit"));
        }
        Assert.Empty((await f.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }
}
