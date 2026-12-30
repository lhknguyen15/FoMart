using System.Collections.Concurrent;
using System.Diagnostics;
using System.Globalization;
using Xunit;
using Xunit.Abstractions;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
public sealed class MultiTillLoadTests(GrossProfitFixture db, ITestOutputHelper output) : IClassFixture<GrossProfitFixture>
{
    public sealed class LoadFactAttribute : FactAttribute
    {
        public LoadFactAttribute()
        {
            if (Environment.GetEnvironmentVariable("FOMART_LOAD_TEST") != "1")
                Skip = "Set FOMART_LOAD_TEST=1 to run the isolated five-till workload.";
        }
    }

    internal static Task SeedCatalogAsync(GrossProfitFixture fixture)
    {
        return fixture.SqlAsync($"""
            ;WITH numbers AS (
                SELECT TOP (5000) ROW_NUMBER() OVER (ORDER BY a.object_id,b.object_id) AS n
                FROM sys.all_objects a CROSS JOIN sys.all_objects b
            )
            INSERT catalog.products(name,created_by)
                SELECT CONCAT('LoadItem', n), {fixture.OwnerId} FROM numbers;
            INSERT catalog.product_units(product_id,name,factor,barcode,sale_price,is_base,is_default_purchase)
                SELECT id,N'chai',1,CONCAT('88800000',RIGHT(CONCAT('00000',SUBSTRING(name,9,5)),5)),10000,1,1
                FROM catalog.products WHERE name LIKE 'LoadItem%';
            """);
    }

    [LoadFact, Trait("Category", "Manual")]
    public async Task FiveUsersSellOneThousandItemsWithoutDuplicateMovements()
    {
        await SeedCatalogAsync(db);
        var tokens = new List<string> { db.OwnerToken, db.StaffToken };
        for (var i = 0; i < 3; i++)
        {
            var phone = $"090005500{i}";
            await db.SendAsync("/api/users", HttpMethod.Post, new { phone, name = $"Quầy {i}", pin = "1234", role = "staff" }, 201);
            var login = await db.SendAsync("/api/auth/login-pin", HttpMethod.Post, new { phone, pin = "1234" }, token: "");
            tokens.Add(login!["accessToken"]!.ToString());
        }

        const string lookup = "/api/products/barcode/8880000000001";
        var item = await db.SendAsync(lookup);
        var productId = item!["productId"]!.GetValue<int>();
        var unitId = item["unitId"]!.GetValue<int>();
        var draft = await db.SendAsync("/api/goods-receipts", HttpMethod.Post,
            new { locationId = 1, lines = new[] { new { unitId, qty = 1100, unitPrice = 6000 } } }, 201);
        await db.SendAsync($"/api/goods-receipts/{draft!["id"]}/complete", HttpMethod.Post, new { });
        var timings = new ConcurrentDictionary<string, ConcurrentBag<double>>();
        void Record(string key, long start) =>
            timings.GetOrAdd(key, _ => []).Add(Stopwatch.GetElapsedTime(start).TotalMilliseconds);

        async Task Till(string token)
        {
            var start = Stopwatch.GetTimestamp();
            var catalog = await db.SendAsync("/api/sales/offline-catalog", token: token);
            Record("catalog", start);
            Assert.True(catalog!["items"]!.AsArray().Count >= 5000);
            for (var i = 0; i < 200; i++)
            {
                start = Stopwatch.GetTimestamp();
                var found = await db.SendAsync(lookup, token: token);
                Record("barcode", start);
                Assert.Equal(unitId, found!["unitId"]!.GetValue<int>());
                if (i % 10 == 0)
                {
                    start = Stopwatch.GetTimestamp();
                    var list = await db.SendAsync("/api/products?keyword=LoadItem&pageSize=25", token: token);
                    Record("search", start);
                    Assert.Equal(5000, list!["totalCount"]!.GetValue<int>());
                }

                var offline = i >= 180;
                var path = offline ? "/api/sales/offline" : "/api/sales";
                var body = new { id = Guid.CreateVersion7(), paymentMethod = "cash", locationId = 1,
                    createdAt = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ", CultureInfo.InvariantCulture),
                    lines = new[] { new { unitId, qty = 1, expectedPrice = 10000, expectedFactor = 1 } } };
                start = Stopwatch.GetTimestamp();
                var sale = await db.SendAsync(path, HttpMethod.Post, body, 201, token);
                Record(offline ? "sync" : "cash", start);
                Assert.Equal("paid", sale!["status"]!.ToString());
                Assert.Equal(10000, sale["total"]!.GetValue<int>());
                if (offline)
                {
                    var replay = await db.SendAsync(path, HttpMethod.Post, body, 200, token);
                    Assert.Equal(sale["code"]!.ToString(), replay!["code"]!.ToString());
                }
            }
        }

        var elapsed = Stopwatch.StartNew();
        await Task.WhenAll(tokens.Select(Till));
        elapsed.Stop();
        output.WriteLine($"Elapsed {elapsed.Elapsed.TotalSeconds:F2}s");
        foreach (var (key, samples) in timings.OrderBy(p => p.Key))
        {
            var ms = samples.Order().ToArray();
            output.WriteLine($"{key} n={ms.Length} p50={ms[(ms.Length-1)/2]:F1} p95={ms[(int)Math.Ceiling(ms.Length*0.95)-1]:F1} max={ms[^1]:F1} ms");
        }
        await db.SqlAsync($"""
            IF NOT EXISTS (
                SELECT 1 FROM sales.sales s JOIN sales.sale_lines l ON l.sale_id=s.id
                WHERE l.product_id={productId} AND s.status='paid'
                HAVING COUNT(DISTINCT s.id)=1000 AND COUNT(DISTINCT s.created_by)=5 AND SUM(l.line_total)=10000000
                    AND SUM(CAST(s.is_offline AS int))=100
            ) THROW 51001, 'Unexpected count, sellers or revenue', 1;
            IF NOT EXISTS (
                SELECT 1 FROM inventory.stock_moves
                WHERE product_id={productId} AND doc_type='sale'
                HAVING COUNT(*)=1000 AND COUNT(DISTINCT sale_line_id)=1000 AND SUM(qty_change)=-1000
            ) THROW 51002, 'Unexpected stock movements', 1;
            """);
        var product = await db.SendAsync("/api/products/" + productId);
        var shelf = product!["stocks"]!.AsArray().Single(s => s!["locationId"]!.GetValue<int>() == 1);
        Assert.Equal(100, shelf!["qty"]!.GetValue<int>());
        Assert.Empty((await db.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }
}
