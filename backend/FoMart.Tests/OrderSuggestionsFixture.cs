using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

// Oracle 8438dcf. Reuse the isolated SQL host, JWTs and ledger helpers only.
public sealed class OrderSuggestionsFixture : IAsyncLifetime
{
    public SlowMovingFixture Host { get; } = new();
    public GrossProfitFixture Db => Host.Data;
    public int Id(string key) => Host.Products[key];
    public Task InitializeAsync() => Host.InitializeAsync();
    public Task DisposeAsync() => Host.DisposeAsync();
    public Task<JsonNode> Read(string query = "", int status = 200, string? token = null) =>
        Host.Report(query, status, token, "/api/purchase-orders/suggestions");

    public async Task<string> Scalar(string sql)
    {
        await using var connection = new SqlConnection(Db.ConnectionString);
        await connection.OpenAsync();
        await using var command = new SqlCommand(sql, connection);
        return (string)(await command.ExecuteScalarAsync())!;
    }

    public async Task F1()
    {
        await Host.Reset();
        Host.Clock.Now = new DateTimeOffset(2026, 12, 12, 5, 0, 0, TimeSpan.Zero);
        await Db.SqlAsync("""
            UPDATE core.stores SET reorder_cover_days=7;
            UPDATE catalog.products SET min_stock=0;
            UPDATE catalog.locations SET is_active=1 WHERE id=2;
            INSERT catalog.suppliers(name,is_active) VALUES(N'An',1),(N'Bình',1),(N'Cũ',0);
            """);
        foreach (var key in "ABCDEFGHIJ") await Host.Product(key.ToString());
        await Db.SqlAsync($"""
            DECLARE @an int=(SELECT MAX(id) FROM catalog.suppliers WHERE name=N'An'),
                    @binh int=(SELECT MAX(id) FROM catalog.suppliers WHERE name=N'Bình'),
                    @old int=(SELECT MAX(id) FROM catalog.suppliers WHERE name=N'Cũ');
            UPDATE p SET name=v.label,default_supplier_id=v.supplier,min_stock=v.minimum,
                needs_count=CASE WHEN v.label IN ('A','E','J') THEN 1 ELSE 0 END
            FROM catalog.products p JOIN (VALUES
                ({Id("A")},'A',@an,10),({Id("B")},'B',@an,8),({Id("C")},'C',@an,9),
                ({Id("D")},'D',@binh,5),({Id("E")},'E',@binh,4),({Id("F")},'F',NULL,3),
                ({Id("G")},'G',@old,2),({Id("H")},'H',@an,5),({Id("I")},'I',@an,5),
                ({Id("J")},'J',@an,0)) v(id,label,supplier,minimum) ON p.id=v.id;
            UPDATE catalog.product_units SET name=N'lon',
                is_default_purchase=CASE WHEN product_id IN ({Id("C")},{Id("I")},{Id("J")}) THEN 1 ELSE 0 END,
                is_active=CASE WHEN product_id={Id("H")} THEN 0 ELSE 1 END
            WHERE product_id BETWEEN {Id("A")} AND {Id("J")};
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_default_purchase,is_active)
            VALUES ({Id("A")},N'lốc',6,6000,1,1),({Id("B")},N'lốc',6,6000,1,1),
                   ({Id("D")},N'thùng',24,24000,1,1),({Id("E")},N'lốc',6,6000,1,1),
                   ({Id("G")},N'lốc',6,6000,1,0);
            """);
        await Host.Stock("A",8,2);
        await Host.Stock("A",-5);
        foreach (var (key,qty) in new[] { ("B",2),("C",5),("E",-3),("F",1),("H",1),("I",5),("J",-1) })
            await Host.Stock(key,qty);
        await Sale("A",12,"2026-11-28T17:00:00",6);
        await Sale("A",20,"2026-12-12T05:00:00",method:"transfer");
        foreach (var (key,qty) in new[] { ("B",28),("C",10),("D",1),("F",7),("G",14),("H",12),("I",70),("J",20) })
            await Sale(key,qty);
        Assert.Empty((await Db.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }

    public async Task Sale(string key, int qty, string at = "2026-12-01T00:00:00", int factor = 1,
        string method = "cash", string status = "paid")
    {
        var id = await Host.Sale(key,at,status,method);
        await Db.SqlAsync($"""
            UPDATE sales.sale_lines SET qty={qty/factor},base_qty={qty},
              unit_id=(SELECT id FROM catalog.product_units WHERE product_id={Id(key)} AND factor={factor})
            WHERE sale_id='{id}';
            """);
    }

    public Task<string> Audit() => Scalar("""
        SELECT (SELECT
          (SELECT * FROM purchasing.purchase_orders ORDER BY id FOR JSON PATH) orders,
          (SELECT * FROM purchasing.purchase_order_lines ORDER BY id FOR JSON PATH) lines,
          (SELECT * FROM inventory.lots ORDER BY id FOR JSON PATH) lots,
          (SELECT id,needs_count FROM catalog.products ORDER BY id FOR JSON PATH) flags
          FOR JSON PATH,WITHOUT_ARRAY_WRAPPER)
        """);
}
