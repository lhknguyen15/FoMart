using System.Diagnostics;
using System.Text.Json.Nodes;
using Xunit;
using Xunit.Abstractions;

namespace FoMart.Tests;

// Phần HTTP của U15/U16. Không thay thế nghiệm thu trình duyệt.
[Collection("ReportWebHosts")]
public sealed class OrderSuggestionFlowTests(OrderSuggestionsFixture f, ITestOutputHelper output)
    : IClassFixture<OrderSuggestionsFixture>
{
    private async Task CheckAsync(string stock, string qty)
    {
        var result = await f.Read();
        var a = result["items"]!.AsArray().Single(r => r!["productId"]!.GetValue<int>() == f.Id("A"))!;
        Assert.Equal(stock, a["stock"]!.GetValue<string>());
        Assert.Equal(qty, a["suggestedQty"]!.GetValue<string>());
        Assert.Empty((await f.Db.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }

    [Fact]
    public async Task SaleCancellationAndDirectReceipt()
    {
        await f.F1();
        await CheckAsync("3", "3");
        var id = Guid.CreateVersion7();
        int unitId = f.Host.Units["A"];
        await f.Db.SendAsync("/api/sales", HttpMethod.Post, new
        {
            id, paymentMethod = "cash", locationId = 1,
            lines = new[] { new { productId = f.Id("A"), unitId, qty = 6 } }
        }, 201);
        // Sales dùng giờ hệ thống, endpoint gợi ý dùng T cố định của kế hoạch.
        await f.Db.SqlAsync($"UPDATE sales.sales SET paid_at='2026-12-12T04:00:00' WHERE id='{id}'");
        await CheckAsync("-3", "4");
        await f.Db.SendAsync($"/api/sales/{id}/cancel", HttpMethod.Post, new { reason = "U15" });
        await CheckAsync("3", "3");

        var receipt = await f.Db.SendAsync("/api/goods-receipts", HttpMethod.Post, new
        {
            locationId = 2, lines = new[] { new { unitId, qty = 7, unitPrice = 800 } }
        }, 201);
        await f.Db.SendAsync($"/api/goods-receipts/{receipt!["id"]}/complete", HttpMethod.Post,
            new { confirmExpiryWarning = true });
        var data = await f.Read();
        Assert.Equal(7, data["totalCount"]!.GetValue<int>());
        Assert.Equal(5, data["suggestedCount"]!.GetValue<int>());
        Assert.DoesNotContain(data["items"]!.AsArray(), r => r!["productId"]!.GetValue<int>() == f.Id("A"));
        Assert.Equal("10:0", await f.Scalar($"""
            SELECT CONCAT(SUM(qty),':',(SELECT COUNT(*) FROM purchasing.purchase_orders))
            FROM inventory.stock WHERE product_id={f.Id("A")}
            """));
        Assert.Empty((await f.Db.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }

    [Fact]
    public async Task Nfr12_ReadFivePagesConcurrently()
    {
        await f.F1();
        // Đọc trước khi nhập nhiều hàng để tái hiện cả khi chạy riêng, không phụ thuộc thứ tự test.
        var small = await f.Read();
        Assert.Equal(8, small["totalCount"]!.GetValue<int>());

        await f.Db.SqlAsync($"""
            UPDATE catalog.products SET min_stock=0;
            DECLARE @first int=(SELECT MAX(id) FROM catalog.products);
            SELECT TOP (14000) CONVERT(int,ROW_NUMBER() OVER(ORDER BY (SELECT NULL))) AS n,
                NEWID() AS saleId INTO #events FROM sys.all_objects a CROSS JOIN sys.all_objects b;
            INSERT catalog.products(name,min_stock,created_by)
                SELECT CONCAT('NFR ',n),1,{f.Db.OwnerId} FROM #events WHERE n<=5000;
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_base,is_default_purchase)
                SELECT id,N'lon',1,1000,1,1 FROM catalog.products WHERE id>@first;
            SELECT ROW_NUMBER() OVER(ORDER BY id) AS n,id,product_id INTO #units
                FROM catalog.product_units WHERE product_id>@first;
            -- Mã riêng của fixture để không cấp 14.000 số chứng từ NO CACHE khi dựng dữ liệu đọc.
            INSERT sales.sales(id,code,status,payment_method,location_id,total,created_by,created_at,paid_at)
                SELECT saleId,CONCAT('NF',n),'paid','cash',1,1000,{f.Db.OwnerId},t.atUtc,t.atUtc FROM #events
                CROSS APPLY (SELECT DATEADD(day,(n-1)/1000,CAST('2026-11-29T01:00:00' AS datetime2)) AS atUtc) t;
            INSERT sales.sale_lines(sale_id,line_no,product_id,unit_id,name_snapshot,qty,unit_price,line_total,base_qty)
                SELECT e.saleId,1,u.product_id,u.id,N'NFR',1,1000,1000,1
                FROM #events e JOIN #units u ON u.n=1+(e.n-1)%5000;
            """);
        var timer = Stopwatch.StartNew();
        var results = await Task.WhenAll(Enumerable.Range(1, 5).Select(page => f.Read($"?page={page}")));
        timer.Stop();
        output.WriteLine("Five concurrent reads (ms): {0}", timer.ElapsedMilliseconds);
        Assert.True(timer.Elapsed < TimeSpan.FromSeconds(15),
            $"Five pages exceeded the frontend timeout: {timer.ElapsedMilliseconds} ms.");
        foreach (var result in results)
        {
            Assert.Equal(5000, result["totalCount"]!.GetValue<int>());
            Assert.Equal(5000, result["suggestedCount"]!.GetValue<int>());
            Assert.Equal(25, result["items"]!.AsArray().Count);
        }
        Assert.Equal(125, results.SelectMany(r => r["items"]!.AsArray())
            .Select(i => i!["productId"]!.GetValue<int>()).Distinct().Count());
    }
}
