using System.IdentityModel.Tokens.Jwt;
using System.Numerics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
public sealed class OrderSuggestionsTests(OrderSuggestionsFixture f) : IClassFixture<OrderSuggestionsFixture>
{
    static JsonArray Rows(JsonNode data) => data["items"]!.AsArray();
    static string? S(JsonNode row,string key) => row[key]?.GetValue<string>();
    static JsonNode Row(JsonNode data,string name) => Rows(data).Single(x=>S(x!,"productName")==name)!;
    static void Counts(JsonNode data,int all,int suggested)
    {
        Assert.Equal(all,data["totalCount"]!.GetValue<int>());
        Assert.Equal(suggested,data["suggestedCount"]!.GetValue<int>());
    }
    async Task<JsonNode> Case(string sql="",string query="")
    {
        await f.F1();
        if(sql.Length>0) await f.Db.SqlAsync(sql);
        return await f.Read(query);
    }

    [Fact] public async Task Fixture_LedgerStockSalesAndClock()
    {
        await f.F1();
        Assert.Equal("3:32",await f.Scalar($"""
            SELECT CONCAT((SELECT SUM(qty) FROM inventory.stock WHERE product_id={f.Id("A")}),':',
              (SELECT SUM(base_qty) FROM sales.sale_lines WHERE product_id={f.Id("A")}))
            """));
        Assert.Equal(12,f.Host.Clock.Now.Day);
        Assert.NotEmpty(await f.Audit());
        await f.Host.Report("?days=60");
    }

    [Fact] public async Task A01_F1()
    {
        await f.F1();
        int reads=f.Host.Clock.ReadCount;
        var data=await f.Read();
        Assert.Equal(reads+1,f.Host.Clock.ReadCount);
        Assert.Equal("2026-11-29",S(data,"from"));
        Assert.Equal("2026-12-12",S(data,"to"));
        Assert.Equal("2026-12-12T05:00:00Z",S(data,"updatedAt"));
        Assert.Equal(7,data["coverDays"]!.GetValue<int>());
        Assert.Equal(25,data["pageSize"]!.GetValue<int>());
        Assert.Equal(1,data["page"]!.GetValue<int>());
        Counts(data,8,6);
        Assert.Equal("ABCHDEFG",string.Concat(Rows(data).Select(x=>S(x!,"productName"))));
        foreach(var (name,stock,sold,avg,days,qty,unit) in new (string,string,string,string,string?,string?,string?)[]
        {
            ("A","3","32","2.29","1.31","3","lốc"), ("B","2","28","2.00","1.00","2","lốc"),
            ("C","5","10","0.71","7.00",null,"lon"), ("H","1","12","0.86","1.17",null,null),
            ("D","0","1","0.07","0.00","1","thùng"), ("E","-3","0","0.00",null,"1","lốc"),
            ("F","1","7","0.50","2.00","3","lon"), ("G","0","14","1.00","0.00","7","lon")
        })
        {
            var row=Row(data,name);
            Assert.Equal(f.Id(name),row["productId"]!.GetValue<int>());
            Assert.Equal(stock,S(row,"stock")); Assert.Equal(sold,S(row,"soldBaseQty"));
            Assert.Equal(avg,S(row,"dailyAverage")); Assert.Equal(days,S(row,"daysLeft"));
            Assert.Equal(qty,S(row,"suggestedQty")); Assert.Equal(unit,S(row,"unitName"));
            Assert.Equal(name switch {"C"=>"not_needed","H"=>"missing_unit",_=>"suggested"},S(row,"status"));
            Assert.Equal(name switch {"F" or "G"=>null,"D" or "E"=>"Bình",_=>"An"},S(row,"supplierName"));
            Assert.True(row.AsObject().ContainsKey("suggestedQty"));
        }
        Assert.Equal(6,Row(data,"A")["factor"]!.GetValue<int>());
        Assert.Equal("default",S(Row(data,"A"),"unitSource"));
        foreach(var key in new[]{"cost","price","revenue","phone","zalo"})
            Assert.DoesNotContain(key,data.ToJsonString(),StringComparison.OrdinalIgnoreCase);
    }

    [Theory][InlineData(false)][InlineData(true)]
    public async Task A02_Unauthorized(bool expired)
    {
        var signer=new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(
            "FoMart-testcontainers-only-signing-key-at-least-32")),SecurityAlgorithms.HmacSha256);
        var stale=new JwtSecurityToken("FoMart.Api","FoMart.Web",expires:DateTime.UtcNow.AddDays(-1),signingCredentials:signer);
        Assert.Empty((await f.Read(status:401,token:expired?new JwtSecurityTokenHandler().WriteToken(stale):"")).AsObject());
    }
    [Fact] public async Task A03_Staff()
    {
        await f.Db.SqlAsync("UPDATE core.stores SET staff_can_see_cost=1");
        Assert.Empty((await f.Read(status:403,token:f.Db.StaffToken)).AsObject());
    }
    [Theory][InlineData("0")][InlineData("-1")][InlineData("1.5")][InlineData("bad")][InlineData("2147483648")]
    public Task A04_InvalidPage(string page)=>f.Read("?page="+page,400);

    [Fact] public async Task A05_Offset()
    {
        var data=await Case(query:"?page=2147483647");
        Counts(data,8,6); Assert.Empty(Rows(data));
    }
    [Fact] public async Task A06_Disabled()
    {
        var data=await Case("UPDATE catalog.products SET min_stock=0");
        Counts(data,0,0); Assert.Empty(Rows(data));
    }
    [Fact] public async Task A07_Threshold()
    {
        await f.F1();
        await f.Db.SqlAsync($"UPDATE catalog.products SET min_stock=1,min_shelf_stock=99 WHERE id={f.Id("B")}");
        var data=await f.Read();
        Assert.Equal("ACHDEFG",string.Concat(Rows(data).Select(x=>S(x!,"productName"))));
    }
    [Fact] public async Task A08_ProductStatus()=>Counts(await Case("""
        UPDATE catalog.products SET status=CASE name WHEN 'A' THEN 'inactive' ELSE 'incomplete' END
        WHERE name IN ('A','B') AND min_stock>0
        """),6,4);

    [Fact] public async Task A09_InactiveWarehouse()
    {
        var a=Row(await Case("UPDATE catalog.locations SET is_active=0 WHERE id=2"),"A");
        Assert.Equal("3",S(a,"stock")); Assert.Equal("32",S(a,"soldBaseQty"));
    }
    [Fact] public async Task A10_Negative()
    {
        var r=await Case();
        Assert.Equal("0",S(Row(r,"D"),"stock"));
        Assert.True(Row(r,"E")["needsCount"]!.GetValue<bool>());
        Assert.Null(Row(r,"E")["daysLeft"]);
    }
    [Fact] public async Task A11_Outside()
    {
        await f.F1();
        await f.Sale("A",6,"2026-11-28T16:59:59.999");
        await f.Sale("A",6,"2026-12-12T05:00:00.001");
        Assert.Equal("32",S(Row(await f.Read(),"A"),"soldBaseQty"));
    }
    [Fact] public async Task A12_PaidNotCreated()
    {
        await f.F1(); await f.Sale("A",6,method:"transfer");
        var a=Row(await f.Read(),"A");
        Assert.Equal("38",S(a,"soldBaseQty")); Assert.Equal("3",S(a,"suggestedQty"));
    }
    [Fact] public async Task A13_Exclusions()
    {
        await f.F1();
        await f.Sale("A",7,method:"transfer",status:"pending_payment");
        await f.Sale("A",7,status:"cancelled");
        var id=await f.Db.LineAsync(null,100,null,"2026-12-01");
        await f.Db.SqlAsync($"""
            UPDATE sales.sale_lines SET name_snapshot=N'A' WHERE sale_id='{id}';
            UPDATE inventory.count_lines SET reason='unrecorded_sale' WHERE product_id={f.Id("A")} AND diff<0;
            INSERT inventory.disposals(status,created_by,decided_by,decided_at)
              VALUES('approved',{f.Db.OwnerId},{f.Db.OwnerId},SYSUTCDATETIME());
            INSERT inventory.disposal_lines(disposal_id,product_id,location_id,base_qty,reason)
              VALUES(SCOPE_IDENTITY(),{f.Id("A")},2,1,'expired');
            """);
        Assert.Equal("32",S(Row(await f.Read(),"A"),"soldBaseQty"));
    }
    [Fact] public async Task A14_FreeHistoricalUnit()
    {
        await f.F1();
        await f.Db.SqlAsync($"""
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_active)
              VALUES({f.Id("D")},N'cũ',1,0,0);
            UPDATE sales.sale_lines SET unit_id=SCOPE_IDENTITY() WHERE product_id={f.Id("D")};
            """);
        Assert.Equal("1",S(Row(await f.Read(),"D"),"soldBaseQty"));
    }

    [Theory][InlineData("C",9,null)][InlineData("C",10,null)][InlineData("C",11,"1")]
    [InlineData("B",27,"2")][InlineData("B",28,"2")][InlineData("B",29,"3")]
    public async Task A15_A16_RoundOnce(string name,int qty,string? expected)
    {
        await f.F1();
        await f.Db.SqlAsync($"UPDATE sales.sale_lines SET qty={qty},base_qty={qty} WHERE product_id={f.Id(name)}");
        var row=Row(await f.Read(),name);
        Assert.Equal(expected,S(row,"suggestedQty"));
        Assert.Equal(expected is null?"not_needed":"suggested",S(row,"status"));
    }
    [Fact] public async Task A17_Cover()
    {
        var data=await Case("UPDATE core.stores SET reorder_cover_days=14");
        Assert.Equal("2026-11-29",S(data,"from")); Assert.Equal("5",S(Row(data,"A"),"suggestedQty"));
    }
    [Fact] public async Task A18_NoDemand()
    {
        await f.F1();
        await f.Db.SqlAsync($"UPDATE sales.sales SET paid_at='2026-11-28T11:00:00' WHERE id IN (SELECT sale_id FROM sales.sale_lines WHERE product_id={f.Id("D")})");
        var d=Row(await f.Read(),"D");
        Assert.Equal("0.00",S(d,"dailyAverage")); Assert.Null(d["daysLeft"]); Assert.Equal("not_needed",S(d,"status"));
    }
    [Fact] public async Task A19_NegativeWithSales()
    {
        await f.F1(); await f.Sale("E",2);
        var e=Row(await f.Read(),"E");
        Assert.Equal("0.00",S(e,"daysLeft")); Assert.Equal("1",S(e,"suggestedQty"));
    }
    [Fact] public async Task A20_Fallbacks()
    {
        var data=await Case();
        foreach(var key in new[]{"F","G"})
        {
            var r=Row(data,key);
            Assert.Equal(key=="F"?"missing":"inactive",S(r,"supplierStatus"));
            Assert.Null(r["supplierId"]); Assert.Null(r["supplierName"]); Assert.Equal("base",S(r,"unitSource"));
        }
        var h=Row(data,"H");
        Assert.Equal("missing",S(h,"unitSource")); Assert.Null(h["factor"]); Assert.Null(h["unitId"]);
    }
    [Fact] public async Task A21_MissingBase()
    {
        await f.F1();
        await f.Db.SqlAsync($"""
            INSERT catalog.products(name,min_stock,created_by) VALUES(N'Legacy',1,{f.Db.OwnerId});
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_default_purchase)
              VALUES(SCOPE_IDENTITY(),N'lốc',6,5000,1);
            """);
        var row=Row(await f.Read(),"Legacy");
        Assert.Null(row["baseUnitName"]); Assert.Equal("missing_unit",S(row,"status"));
    }
    [Fact] public async Task A22_OpenOrders()
    {
        await f.F1();
        await f.Db.SqlAsync($"""
            DECLARE @ids TABLE(id int,status varchar(10));
            INSERT purchasing.purchase_orders(supplier_id,status,created_by)
              OUTPUT inserted.id,inserted.status INTO @ids
              SELECT default_supplier_id,v.status,{f.Db.OwnerId} FROM catalog.products
              CROSS JOIN (VALUES('ordered'),('partial')) v(status) WHERE id={f.Id("A")};
            INSERT purchasing.purchase_order_lines(purchase_order_id,product_id,unit_id,qty,received_qty)
              SELECT id,{f.Id("A")},{f.Host.Units["A"]},20,IIF(status='ordered',0,1) FROM @ids;
            """);
        Assert.Equal("3",S(Row(await f.Read(),"A"),"suggestedQty"));
    }
    [Fact] public async Task A23_DuplicateNames()
    {
        await f.F1();
        await f.Db.SqlAsync($"""
            UPDATE catalog.suppliers SET name=N'An' WHERE id=(SELECT default_supplier_id FROM catalog.products WHERE id={f.Id("D")});
            UPDATE catalog.products SET name=N'A' WHERE id={f.Id("B")};
            """);
        var rows=Rows(await f.Read());
        Assert.Equal("ABCHDEFG".Select(c=>f.Id(c.ToString())),rows.Select(x=>x!["productId"]!.GetValue<int>()));
        Assert.NotEqual(rows[0]!["supplierId"]!.GetValue<int>(),rows[4]!["supplierId"]!.GetValue<int>());
    }
    [Fact] public async Task A24_Pages()
    {
        await f.F1();
        await f.Db.SqlAsync("UPDATE catalog.products SET min_stock=0");
        var names=Enumerable.Range(1,26).Select(i=>$"P{i:00}").ToArray();
        foreach(var name in names)
        {
            await f.Host.Product(name);
            await f.Host.Stock(name,-1);
        }
        await f.Db.SqlAsync($"""
            UPDATE catalog.products SET min_stock=1,default_supplier_id=
            (SELECT default_supplier_id FROM catalog.products WHERE id={f.Id("A")})
            WHERE id BETWEEN {f.Id("P01")} AND {f.Id("P26")};
            """);
        var first=await f.Read(); var last=await f.Read("?page=2");
        Counts(first,26,26); Counts(last,26,26);
        Assert.Equal(25,Rows(first).Count); Assert.Single(Rows(last));
        Assert.Equal(names.Select(f.Id),Rows(first).Concat(Rows(last)).Select(x=>x!["productId"]!.GetValue<int>()));
    }
    [Fact] public void A25_ExactInteger()
    {
        // Late binding keeps the suite executable before the new domain rule exists.
        var rule=Type.GetType("FoMart.Domain.Rules.OrderSuggestionRules, FoMart.Domain")?.GetMethod("SuggestedQty");
        Assert.NotNull(rule);
        var result=rule.Invoke(null,[(BigInteger)9007199254740993L,BigInteger.Zero,7,1]);
        var qty=Assert.IsType<BigInteger>(result);
        Assert.Equal((BigInteger)4503599627370497L,qty);
        var json=JsonSerializer.Serialize(new { suggestedQty=qty.ToString(System.Globalization.CultureInfo.InvariantCulture) });
        Assert.Equal("4503599627370497",S(JsonNode.Parse(json)!,"suggestedQty"));
    }
    [Fact] public async Task A26_WideStock()
    {
        await f.F1();
        await f.Host.Product("Wide");
        await f.Db.SqlAsync($"UPDATE catalog.products SET min_stock=1 WHERE id={f.Id("Wide")}");
        await f.Host.Stock("Wide",-1500000000); await f.Host.Stock("Wide",-1500000000,2);
        var row=Row(await f.Read(),"SM Wide");
        Assert.Equal("-3000000000",S(row,"stock")); Assert.Equal("3000000000",S(row,"suggestedQty"));
    }
    [Fact] public async Task A27_AtomicSale()
    {
        await f.F1();
        await using var c=new SqlConnection(f.Db.ConnectionString);
        await c.OpenAsync();
        await using var tx=(SqlTransaction)await c.BeginTransactionAsync();
        await using var cmd=new SqlCommand($"""
            SET QUOTED_IDENTIFIER ON;
            DECLARE @id uniqueidentifier=NEWID();
            INSERT sales.sales(id,status,payment_method,location_id,total,created_by,created_at,paid_at)
            VALUES(@id,'paid','cash',2,6000,{f.Db.OwnerId},'2026-12-10','2026-12-10');
            INSERT sales.sale_lines(sale_id,line_no,product_id,unit_id,name_snapshot,qty,unit_price,line_total,base_qty)
            VALUES(@id,1,{f.Id("A")},{f.Host.Units["A"]},N'A',6,1000,6000,6);
            DECLARE @line int=SCOPE_IDENTITY();
            INSERT inventory.stock_moves(product_id,lot_id,location_id,qty_change,unit_cost,doc_type,sale_line_id,user_id)
            SELECT product_id,lot_id,2,-6,1,'sale',@line,{f.Db.OwnerId} FROM inventory.stock
            WHERE product_id={f.Id("A")} AND location_id=2;
            """,c,tx);
        await cmd.ExecuteNonQueryAsync();
        static string State(JsonNode data)
        {
            Counts(data,8,6);
            var a=Row(data,"A");
            return $"{S(a,"stock")}:{S(a,"soldBaseQty")}:{S(a,"suggestedQty")}";
        }
        Assert.Equal("3:32:3",State(await f.Read()));
        var readers=Enumerable.Range(0,8).Select(_=>f.Read()).ToArray();
        await tx.CommitAsync();
        foreach(var data in await Task.WhenAll(readers)) Assert.True(State(data) is "3:32:3" or "-3:38:4");
        Assert.Equal("-3:38:4",State(await f.Read()));
    }
    [Fact] public async Task A28_ReadOnly()
    {
        await f.F1();
        var before=(await f.Host.Audit(),await f.Audit());
        await f.Read(); await f.Read();
        Assert.Equal(before,(await f.Host.Audit(),await f.Audit()));
    }
}
