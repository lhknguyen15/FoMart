using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

// Expected từ f721cb1; không dùng DTO/service báo cáo để tạo oracle.
public sealed class BestSellersTests(GrossProfitFixture f) : IClassFixture<GrossProfitFixture>
{
    private const string Url = "/api/reports/best-sellers?from=2026-11-29&to=2026-11-30";
    private async Task<JsonNode> Report(string query = "") => (await f.SendAsync(Url + query))!;
    private static string S(JsonNode n, string key) => n[key]!.GetValue<string>();
    private static int N(JsonNode n, string key) => n[key]!.GetValue<int>();
    private async Task<Guid> Line(string? product, long revenue, int? qty, Guid? saleId = null, string paidAt = "2026-11-29T10:00:00", string status = "paid")
    {
        var id = await f.LineAsync(product, revenue, null, paidAt, saleId, status);
        await f.SqlAsync($"UPDATE sales.sale_lines SET base_qty={(qty?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "NULL")} WHERE sale_id='{id}' AND line_no=(SELECT MAX(line_no) FROM sales.sale_lines WHERE sale_id='{id}');");
        return id;
    }
    private async Task F1()
    {
        await f.ResetAsync();
        var sale = await Line("A", 240000, 24); await Line("A", 24000, 2, sale);
        await Line("B", 300000, 10); await Line("C", 0, 30); await Line("D", 300000, 10); await Line("E", 50000, 5); await Line(null, 45000, null);
        await Line("A", 999999, 1000, status: "pending_payment"); await Line("B", 999999, 1000, status: "cancelled");
    }
    internal async Task SeedReviewAsync()
    {
        await F1();
        await f.SqlAsync($"UPDATE catalog.products SET name=CASE id WHEN {f.Products["A"]} THEN N'Nước mẫu' WHEN {f.Products["B"]} THEN N'Bánh mẫu' WHEN {f.Products["C"]} THEN N'Hàng tặng' WHEN {f.Products["D"]} THEN N'Hộp mẫu' ELSE N'Nước mẫu' END WHERE id IN ({f.Products["A"]},{f.Products["B"]},{f.Products["C"]},{f.Products["D"]},{f.Products["E"]}); UPDATE catalog.products SET status='inactive' WHERE id={f.Products["E"]}; UPDATE catalog.product_units SET name=CASE product_id WHEN {f.Products["B"]} THEN N'gói' WHEN {f.Products["C"]} THEN N'cái' WHEN {f.Products["D"]} THEN N'hộp' ELSE N'chai' END WHERE is_base=1 AND product_id IN ({f.Products["A"]},{f.Products["B"]},{f.Products["C"]},{f.Products["D"]},{f.Products["E"]});");
    }
    private void Order(JsonNode r, params string[] products) => Assert.Equal(products.Select(p => f.Products[p]), r["items"]!.AsArray().Select(x => N(x!, "productId")));
    private static void Money(JsonNode r, string all, string declared, string undeclared, string top, string other)
    {
        var s = r["summary"]!;
        Assert.Equal(all, S(s, "revenue")); Assert.Equal(declared, S(s, "declaredRevenue")); Assert.Equal(undeclared, S(s, "undeclaredRevenue")); Assert.Equal(top, S(s, "topRevenue")); Assert.Equal(other, S(s, "otherRevenue"));
    }
    [Fact] public Task BS01_Anonymous() => f.SendAsync(Url, status: 401, token: "");
    [Fact] public async Task BS02_Staff() { await f.SqlAsync("UPDATE core.stores SET staff_can_see_cost=1;"); await f.SendAsync(Url, status: 403, token: f.StaffToken); }
    [Fact] public async Task BS03_QuantityF1() { await F1(); var r = await Report(); Order(r, "C", "A", "B", "D", "E"); Money(r,"959000","914000","45000","914000","0"); Assert.Equal("26", S(r["items"]![1]!,"baseQty")); Assert.Equal(6,N(r["summary"]!,"paidCount")); Assert.Equal(7,N(r["summary"]!,"lineCount")); }
    [Fact] public async Task BS04_RevenueF1() { await F1(); var r=await Report("&metric=revenue"); Order(r,"B","D","A","E","C"); Money(r,"959000","914000","45000","914000","0"); }
    [Fact] public async Task BS05_DistinctProductInvoice() { await F1(); var a=(await Report())["items"]!.AsArray().Single(x=>N(x!,"productId")==f.Products["A"])!; Assert.Equal(1,N(a,"paidCount")); Assert.Equal(2,N(a,"lineCount")); }
    private async Task<JsonNode> RealSale(bool multiUnit)
    {
        await f.ResetAsync();
        var p=await f.SendAsync("/api/products",HttpMethod.Post,new {name="Best seller real",units=new[]{new{name="chai",factor=1,salePrice=12000,isBase=true,isDefaultPurchase=true},new{name="thùng",factor=24,salePrice=240000,isBase=false,isDefaultPurchase=false}}},201);
        var unit=N(p!["units"]!.AsArray().Single(u=>S(u!,"name")=="chai")!,"id");
        var box=N(p["units"]!.AsArray().Single(u=>S(u!,"name")=="thùng")!,"id");
        foreach(var cost in new[]{3000,4000}) { var receipt=await f.SendAsync("/api/goods-receipts",HttpMethod.Post,new{locationId=1,lines=new[]{new{unitId=unit,qty=20,unitPrice=cost}}},201);await f.SendAsync($"/api/goods-receipts/{receipt!["id"]}/complete",HttpMethod.Post,new{confirmExpiryWarning=true}); }
        var lines=multiUnit?new[]{new{unitId=box,qty=1},new{unitId=unit,qty=2}}:new[]{new{unitId=unit,qty=25}};
        var sale=await f.SendAsync("/api/sales",HttpMethod.Post,new{id=Guid.CreateVersion7(),paymentMethod="cash",lines},201);
        await f.SqlAsync($"UPDATE sales.sales SET paid_at='2026-11-29T10:00:00' WHERE id='{sale!["id"]}';");
        return (await Report())["items"]![0]!;
    }
    [Fact] public async Task BS06_NoLotMultiplication() { var item=await RealSale(false);Assert.Equal("25",S(item,"baseQty"));Assert.Equal("300000",S(item,"revenue"));Assert.Equal(1,N(item,"lineCount")); }
    [Fact] public async Task BS07_PriceSnapshot() { await f.ResetAsync();await Line("A",12345,1);await f.SqlAsync($"UPDATE catalog.product_units SET sale_price=999999 WHERE product_id={f.Products["A"]};");Assert.Equal("12345",S((await Report())["summary"]!,"revenue")); }
    [Fact] public async Task BS08_RealMultiUnit() { var item=await RealSale(true);Assert.Equal("26",S(item,"baseQty"));Assert.Equal("264000",S(item,"revenue"));Assert.Equal(1,N(item,"paidCount")); }
    [Fact] public async Task BS09_CutoffK()
    {
        await f.ResetAsync();var ids=new List<int>();
        for(var i=1;i<=11;i++) { var p=await f.SendAsync("/api/products",HttpMethod.Post,new{name=$"Cutoff {i}",units=new[]{new{name="cái",factor=1,salePrice=1000,isBase=true,isDefaultPurchase=true}}},201);var id=N(p!,"id");ids.Add(id);f.Products[$"K{i}"]=id;var q=i<=2?1:i;await Line($"K{i}",q*1000,q); }
        foreach(var metric in new[]{"quantity","revenue"}) { var r=await Report($"&metric={metric}");Assert.Equal(10,r["items"]!.AsArray().Count);Assert.Equal(ids[0],N(r["items"]![9]!,"productId"));Money(r,"65000","65000","0","64000","1000");var all=await Report($"&metric={metric}&limit=20");Assert.Equal(11,all["items"]!.AsArray().Count);Money(all,"65000","65000","0","65000","0"); }
    }
    [Fact] public async Task BS10_TieUsesIdOnly() { await f.ResetAsync();await Line("A",1,10);await Line("B",100,10);Order(await Report(),"A","B");await f.ResetAsync();await Line("A",100,1);await Line("B",100,10);Order(await Report("&metric=revenue"),"A","B"); }
    [Fact] public async Task BS11_CurrentMetadata()
    {
        await f.ResetAsync();await Line("A",10,1);await Line("B",20,1);
        await f.SqlAsync($"UPDATE catalog.products SET name=N'Same',status='inactive',category_id=NULL WHERE id IN ({f.Products["A"]},{f.Products["B"]});");
        try { var r=await Report();Assert.Equal(2,r["items"]!.AsArray().Count);Assert.All(r["items"]!.AsArray(),i=>{Assert.Equal("Same",S(i!,"name"));Assert.Null(i!["categoryId"]);}); }
        finally { await f.SqlAsync($"UPDATE catalog.products SET status='active' WHERE id IN ({f.Products["A"]},{f.Products["B"]});"); }
    }
    // BS-11/BS-D3: metadata hiện tại qua API thật, tiền/số lượng lịch sử giữ nguyên.
    [Fact] public async Task BS11_CurrentNamedCategoryAndBaseUnit()
    {
        await f.ResetAsync();
        var originalCategory = await f.SendAsync("/api/categories", HttpMethod.Post, new { name = "Nhóm ban đầu BS11" }, 201);
        var currentCategory = await f.SendAsync("/api/categories", HttpMethod.Post, new { name = "Nhóm hiện tại BS11" }, 201);
        var product = await f.SendAsync("/api/products", HttpMethod.Post, new
        {
            name = "Tên lúc bán BS11", categoryId = N(originalCategory!, "id"),
            units = new[] { new { name = "chai", factor = 1, salePrice = 1000, isBase = true, isDefaultPurchase = true } }
        }, 201);
        var productId = N(product!, "id");
        var unitId = N(product!["units"]![0]!, "id");
        f.Products["Metadata"] = productId;
        await Line("Metadata", 12345, 26);
        var before = (await Report())["items"]![0]!;
        Assert.Equal("Nhóm ban đầu BS11", S(before, "categoryName"));
        Assert.Equal("chai", S(before, "baseUnitName"));

        await f.SendAsync($"/api/products/{productId}", HttpMethod.Put,
            new { name = "Tên hiện tại BS11", categoryId = N(currentCategory!, "id"), status = "inactive" });
        await f.SendAsync($"/api/products/{productId}/units/{unitId}", HttpMethod.Put,
            new { name = "lon", factor = 1, salePrice = 99999, isDefaultPurchase = true, isActive = true });

        var report = await Report();
        var item = Assert.Single(report["items"]!.AsArray())!;
        Assert.Equal(productId, N(item, "productId"));
        Assert.Equal("Tên hiện tại BS11", S(item, "name"));
        Assert.Equal(N(currentCategory!, "id"), N(item, "categoryId"));
        Assert.Equal("Nhóm hiện tại BS11", S(item, "categoryName"));
        Assert.Equal("lon", S(item, "baseUnitName"));
        Assert.Equal("26", S(item, "baseQty"));
        Assert.Equal("12345", S(item, "revenue"));
        Money(report, "12345", "12345", "0", "12345", "0");
    }
    [Fact] public async Task BS12_Undeclared() { await F1();var s=(await Report())["summary"]!;Assert.Equal(1,N(s,"undeclaredLineCount"));Assert.Equal(1,N(s,"undeclaredPaidCount"));Assert.Equal(5,N(s,"productCount")); }
    [Fact] public async Task BS13_OnlyUndeclared() { await f.ResetAsync();await Line(null,45000,null);var r=await Report();Assert.Empty(r["items"]!.AsArray());Money(r,"45000","0","45000","0","0");Assert.Equal(1,N(r["summary"]!,"paidCount")); }
    [Fact] public async Task BS14_MissingQuantityQ()
    {
        await f.ResetAsync();await Line("A",10000,2);await Line("A",5000,null);await Line("B",20000,1);
        var qty=await Report();Order(qty,"B");Money(qty,"35000","35000","0","20000","15000");Assert.Equal(1,N(qty["summary"]!,"unknownQuantityLineCount"));Assert.Equal(1,N(qty["summary"]!,"unknownQuantityProductCount"));
        var rev=await Report("&metric=revenue");Order(rev,"B","A");Assert.Null(rev["items"]![1]!["baseQty"]);Money(rev,"35000","35000","0","35000","0");
    }
    [Fact] public async Task BS15_ZeroRevenue() { await f.ResetAsync();await Line("C",0,30);var r=await Report();Order(r,"C");Assert.Equal(1,N(r["summary"]!,"paidCount")); }
    [Fact] public async Task BS16_DistinctSummaryM() { await f.ResetAsync();var id=await Line("A",10,1);await Line("B",20,1,id);Assert.Equal(1,N((await Report())["summary"]!,"paidCount")); }
    [Fact] public async Task BS17_States() { await f.ResetAsync();await Line("A",999,99,status:"cancelled");await Line("B",999,99,status:"pending_payment");Assert.Empty((await Report())["items"]!.AsArray()); }
    [Fact] public async Task BS18_PaidDate() { await f.ResetAsync();await Line("A",100,1);Assert.Equal("100",S((await Report())["summary"]!,"revenue"));var excluded=(await f.SendAsync("/api/reports/best-sellers?from=2026-11-28&to=2026-11-28"))!;Money(excluded,"0","0","0","0","0");Assert.Empty(excluded["items"]!.AsArray()); }
    [Fact] public async Task BS19_StartBoundary() { await f.ResetAsync();await Line("A",10,1,paidAt:"2026-11-28T17:00:00");await Line("B",20,1,paidAt:"2026-11-28T16:59:59.999");Assert.Equal("10",S((await Report())["summary"]!,"revenue")); }
    [Fact] public async Task BS20_EndBoundary() { await f.ResetAsync();await Line("A",10,1,paidAt:"2026-11-30T16:59:59.999");await Line("B",20,1,paidAt:"2026-11-30T17:00:00");Assert.Equal("10",S((await Report())["summary"]!,"revenue")); }
    [Fact] public async Task BS21_CancelLater() { await f.ResetAsync();var id=await Line(null,10,null);await f.SendAsync($"/api/sales/{id}/cancel",HttpMethod.Post,new{reason="test"});Money(await Report(),"0","0","0","0","0"); }
    [Theory][InlineData("")][InlineData("?from=bad&to=2026-11-30")][InlineData("?from=2026-02-30&to=2026-11-30")][InlineData("?from=2026-11-30&to=2026-11-29")][InlineData("?from=9999-12-31&to=9999-12-31")]
    public Task BS22_InvalidDate(string query) => f.SendAsync("/api/reports/best-sellers"+query,status:400);
    [Fact] public async Task BS23_RangeLimit() { var today=DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow,TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh")));await f.SendAsync($"/api/reports/best-sellers?from={today.AddDays(-365):yyyy-MM-dd}&to={today:yyyy-MM-dd}");await f.SendAsync($"/api/reports/best-sellers?from={today.AddDays(-366):yyyy-MM-dd}&to={today:yyyy-MM-dd}",status:400);await f.SendAsync("/api/reports/best-sellers?from=2024-02-29&to=2024-02-29"); }
    [Theory][InlineData("&metric=other")][InlineData("&limit=0")][InlineData("&limit=-1")][InlineData("&limit=11")][InlineData("&limit=bad")]
    public Task BS24_InvalidOptions(string query) => f.SendAsync(Url+query,status:400);
    [Fact] public async Task BS25_LargeL() { await f.ResetAsync();await Line("A",9007199254740992,2000000000);await Line("A",1,2000000000);var r=await Report();Assert.Equal("9007199254740993",S(r["summary"]!,"revenue"));Assert.Equal("4000000000",S(r["items"]![0]!,"baseQty")); }
    [Fact] public async Task BS26_Empty() { await f.ResetAsync();var r=await Report();Money(r,"0","0","0","0","0");Assert.Empty(r["items"]!.AsArray());Assert.Equal(0,N(r["summary"]!,"paidCount"));Assert.EndsWith("Z",S(r,"updatedAt"));Assert.Equal("quantity",S(r,"metric"));Assert.Equal(10,N(r,"limit")); }
    [Fact] public async Task BS27_Reconcile() { await F1();foreach(var metric in new[]{"quantity","revenue"}){var r=await Report("&metric="+metric);var s=r["summary"]!;Assert.Equal(long.Parse(S(s,"revenue"),System.Globalization.CultureInfo.InvariantCulture),long.Parse(S(s,"declaredRevenue"),System.Globalization.CultureInfo.InvariantCulture)+long.Parse(S(s,"undeclaredRevenue"),System.Globalization.CultureInfo.InvariantCulture));Assert.Equal(Enumerable.Range(1,5),r["items"]!.AsArray().Select(i=>N(i!,"rank")));} }
    [Fact] public async Task BS28_OtherReports() { await F1();var r=await Report();foreach(var name in new[]{"revenue","gross-profit"}){var other=await f.SendAsync($"/api/reports/{name}?from=2026-11-29&to=2026-11-30");Assert.Equal(other!["summary"]!["revenue"]!.ToString(),S(r["summary"]!,"revenue"));Assert.Equal(N(other["summary"]!,"paidCount"),N(r["summary"]!,"paidCount"));} }
    [Fact] public async Task BS29_CancellationBarrier()
    {
        await f.ResetAsync();var id=await Line("A",10,1);await using var cn=new SqlConnection(f.ConnectionString);await cn.OpenAsync();await using var tx=(SqlTransaction)await cn.BeginTransactionAsync();
        await using(var cmd=new SqlCommand($"UPDATE sales.sales SET status='cancelled',cancelled_by={f.OwnerId},cancelled_at=SYSUTCDATETIME(),cancel_reason=N'barrier' WHERE id='{id}'",cn,tx))await cmd.ExecuteNonQueryAsync();
        var before=await Report();Money(before,"10","10","0","10","0");Assert.Single(before["items"]!.AsArray());await tx.CommitAsync();var after=await Report();Money(after,"0","0","0","0","0");Assert.Empty(after["items"]!.AsArray());
    }
    [Fact] public async Task BS30_ReadOnly()
    {
        await F1();var before=await Report();
        var p=await f.SendAsync("/api/products",HttpMethod.Post,new{name="Stock operations are not historical sales",units=new[]{new{name="cái",factor=1,salePrice=100,isBase=true,isDefaultPurchase=true}}},201);
        var unit=N(p!["units"]![0]!,"id");var product=N(p,"id");
        var receipt=await f.SendAsync("/api/goods-receipts",HttpMethod.Post,new{locationId=2,lines=new[]{new{unitId=unit,qty=2,unitPrice=100}}},201);
        await f.SendAsync($"/api/goods-receipts/{receipt!["id"]}/complete",HttpMethod.Post,new{confirmExpiryWarning=true});
        // Sale hôm nay nằm ngoài khoảng lịch sử, kích hoạt chuyển từ kho sau lên kệ (BR-18).
        await f.SendAsync("/api/sales",HttpMethod.Post,new{id=Guid.CreateVersion7(),paymentMethod="cash",lines=new[]{new{unitId=unit,qty=1}}},201);
        var count=await f.SendAsync("/api/stock-counts",HttpMethod.Post,new{scopeType="location",locationId=1},201);var countId=N(count!,"id");
        await f.SendAsync($"/api/stock-counts/{countId}/lines",HttpMethod.Put,new{productId=product,locationId=1,countedQty=1});
        var submitted=await f.SendAsync($"/api/stock-counts/{countId}/submit",HttpMethod.Post,new{skipUncounted=true});var line=submitted!["lines"]!.AsArray().Single(l=>N(l!,"productId")==product)!;
        await f.SendAsync($"/api/stock-counts/{countId}/approve",HttpMethod.Post,new{lines=new[]{new{lineId=N(line,"id"),reason="other",adjustUnitCost=100}}});
        var after=await Report();Assert.Equal(before["summary"]!.ToJsonString(),after["summary"]!.ToJsonString());Assert.Equal(before["items"]!.ToJsonString(),after["items"]!.ToJsonString());
        await Report("&metric=revenue");Assert.Empty((await f.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }
}
