using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

// UC-07, f8f4db8. Mỗi ca dùng sản phẩm riêng trong SQL Server tạm.
public sealed class StockTransferTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    private const string Api = "/api/transfers";
    private const string Suggestions = Api + "/suggestions?fromLocationId=2&toLocationId=1";
    private static readonly DateOnly Today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));

    private async Task<int> Number(string sql)
    {
        await using var connection = new SqlConnection(db.ConnectionString);
        await connection.OpenAsync();
        await using var command = new SqlCommand(sql, connection);
        return Convert.ToInt32(await command.ExecuteScalarAsync(), System.Globalization.CultureInfo.InvariantCulture);
    }

    private Task<int> Unit(int product, int factor = 1) =>
        Number($"SELECT id FROM catalog.product_units WHERE product_id={product} AND factor={factor}");
    private Task<int> Stock(int product, int place) =>
        Number($"SELECT COALESCE(SUM(qty),0) FROM inventory.stock WHERE product_id={product} AND location_id={place}");

    private async Task Receive(int locationId, int unitId, int qty, int unitPrice, int? days = null)
    {
        var draft = await db.SendAsync("/api/goods-receipts", HttpMethod.Post, new {
            locationId, lines = new[] { new { unitId, qty, unitPrice, expiryDate = days is int d ? Today.AddDays(d) : (DateOnly?)null } }
        }, 201);
        await db.SendAsync($"/api/goods-receipts/{draft!["id"]}/complete", HttpMethod.Post, new { confirmExpiryWarning = true });
    }

    private async Task<int> Milk(int product)
    {
        await db.SqlAsync($"""
            UPDATE catalog.products SET track_expiry=1,min_shelf_stock=12 WHERE id={product};
            UPDATE catalog.product_units SET sale_price=10000 WHERE product_id={product};
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_active) VALUES({product},N'lốc',6,60000,1);
            """);
        var unit = await Unit(product);
        await Receive(1,unit,3,8000,10);
        await Receive(2,unit,8,7000,7);
        await Receive(2,unit,4,6000,2);
        return unit;
    }

    private static object Move(int unitId, int qty, Guid? key = null, int to = 1) =>
        new { requestId = key ?? Guid.NewGuid(), fromLocationId = 2, toLocationId = to, lines = new[] { new { unitId, qty } } };

    [Fact]
    public async Task A01_A02_A06_PermissionsAndValidation()
    {
        var unit = await Unit(db.Products["E"]);
        foreach (var path in new[] { Api, Suggestions, Api + "/1" }) await db.SendAsync(path,status:401,token:"");
        await db.SendAsync(Api,HttpMethod.Post,Move(unit,1),401,"");
        await db.SendAsync(Api,HttpMethod.Post,Move(unit,1,to:2),400);
        await db.SendAsync(Api,HttpMethod.Post,Move(unit,1,to:999999),404);
        await db.SendAsync(Api,HttpMethod.Post,Move(unit,1,Guid.Empty),400);
        foreach (var qty in new[] { 0,-1 }) await db.SendAsync(Api,HttpMethod.Post,Move(unit,qty),400);
        await db.SendAsync(Api,HttpMethod.Post,Move(unit,1),409);
    }

    [Fact]
    public async Task A03_A04_A08_A10_ManualFefoAndReplay()
    {
        var product = db.Products["A"];
        var unit = await Milk(product);
        async Task<int> Suggested()
        {
            var data = await db.SendAsync(Suggestions,token:db.StaffToken);
            return data!["items"]!.AsArray().Single(i => i!["productId"]!.GetValue<int>() == product)!["suggestedQty"]!.GetValue<int>();
        }
        Assert.Equal(9,await Suggested());
        var requestId = Guid.NewGuid();
        var post = new { requestId, fromLocationId=2, toLocationId=1, isAuto=true, createdBy=-1,
            lines=new[] { new { unitId=await Unit(product,6),qty=1 },new { unitId=unit,qty=1 } } };
        var result = (await db.SendAsync(Api,HttpMethod.Post,post,201,db.StaffToken))!;
        var id = result["id"]!.GetValue<int>();
        Assert.False(result["isAuto"]!.GetValue<bool>());
        Assert.Equal(7,result["lines"]!.AsArray().Single()!["baseQty"]!.GetValue<int>());
        Assert.DoesNotContain("unitCost",result.ToJsonString(),StringComparison.OrdinalIgnoreCase);
        Assert.Equal(id,(await db.SendAsync(Api,HttpMethod.Post,post,200,db.StaffToken))!["id"]!.GetValue<int>());
        await db.SendAsync(Api,HttpMethod.Post,post,409);
        await db.SendAsync(Api,HttpMethod.Post,Move(unit,1,requestId),409,db.StaffToken);
        Assert.Equal(5,await Stock(product,2));
        Assert.Equal(10,await Stock(product,1));
        Assert.Equal(2,await Suggested());
        Assert.Equal(4,await Number($"SELECT COUNT(*) FROM inventory.stock_moves m JOIN inventory.transfer_lines l ON l.id=m.transfer_line_id WHERE l.transfer_id={id}"));
        Assert.Equal(2,await Number($"""
            SELECT COUNT(*) FROM inventory.stock_moves a JOIN inventory.stock_moves b ON a.lot_id=b.lot_id AND a.transfer_line_id=b.transfer_line_id
            WHERE a.product_id={product} AND a.location_id=2 AND b.location_id=1 AND a.qty_change=-b.qty_change
              AND ((a.unit_cost=6000 AND b.qty_change=4) OR (a.unit_cost=7000 AND b.qty_change=3))
            """));
        await db.SendAsync(Api+"/"+id,token:db.StaffToken);
        await db.SendAsync(Api,HttpMethod.Post,Move(unit,1),201);
        Assert.Equal(11,await Stock(product,1));
        Assert.Equal(104000,await Number($"SELECT SUM(s.qty*l.unit_cost) FROM inventory.stock s JOIN inventory.lots l ON l.id=s.lot_id WHERE s.product_id={product}"));
    }

    [Fact]
    public async Task A05_A07_FifoAndAtomicShortage()
    {
        var product = db.Products["B"];
        var unit = await Unit(product);
        await Receive(2,unit,2,200);
        await Receive(2,unit,3,300);
        var lines = new[] { new { unitId=unit, qty=4 }, new { unitId=await Unit(db.Products["E"]), qty=1 } };
        await db.SendAsync(Api,HttpMethod.Post,new { requestId=Guid.NewGuid(),fromLocationId=2,toLocationId=1,lines },409);
        Assert.Equal(5,await Stock(product,2));
        await db.SendAsync(Api,HttpMethod.Post,Move(unit,4),201);
        Assert.Equal(1,await Stock(product,2));
        Assert.Equal(300,await Number($"SELECT SUM(qty*unit_cost) FROM inventory.stock s JOIN inventory.lots l ON l.id=s.lot_id WHERE s.product_id={product} AND s.location_id=2"));
    }

    [Theory]
    [InlineData("C",true)]
    [InlineData("D",false)]
    public async Task A08_A09_Concurrent(string key,bool replay)
    {
        var product = db.Products[key];
        var unit = await Unit(product);
        await Receive(2,unit,10,500);
        var post = Move(unit,7);
        async Task<int> Send(object body)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post,Api) { Content=JsonContent.Create(body) };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer",db.OwnerToken);
            using var response = await db.Client.SendAsync(request);
            return (int)response.StatusCode;
        }
        var codes = await Task.WhenAll(Send(post),Send(replay ? post : Move(unit,7)));
        Assert.Equal<int>(replay ? [200,201] : [201,409], codes.Order());
        Assert.Equal(3,await Stock(product,2));
        Assert.Equal(7,await Stock(product,1));
    }

    private async Task<(int Product, int Unit)> FreshProduct(string name)
    {
        var item = (await db.SendAsync("/api/products",HttpMethod.Post,new {
            name, trackExpiry=true, minShelfStock=10,
            units=new[] { new { name="hộp",factor=1,salePrice=10000,isBase=true,isDefaultPurchase=true } }
        },201))!;
        var product = item["id"]!.GetValue<int>();
        return (product,await Unit(product));
    }

    [Theory]
    [InlineData(5,1,0)]
    [InlineData(8,0,-2)]
    public async Task A13_GlobalFefoAndShortSale(int qty,int remaining,int shelf)
    {
        var (product,unitId) = await FreshProduct("F5 "+qty);
        async Task<int> Place(string type) =>
            (await db.SendAsync("/api/locations",HttpMethod.Post,new { name=$"F5 {type} {qty}",type },201))!["id"]!.GetValue<int>();
        int x = await Place("storage"), other = await Place("shelf");
        await Receive(1,unitId,1,5000,10);
        await Receive(2,unitId,2,4000,5);
        await Receive(x,unitId,3,3000,3);
        await Receive(other,unitId,9,2000,2);
        var id = Guid.CreateVersion7();
        await db.SendAsync("/api/sales",HttpMethod.Post,new { id,lines=new[] { new {unitId,qty} } },201);
        Assert.Equal(2,await Number($"SELECT COUNT(*) FROM inventory.transfers WHERE sale_id='{id}'"));
        Assert.Equal(remaining,await Stock(product,2));
        Assert.Equal(0,await Stock(product,x));
        Assert.Equal(9,await Stock(product,other));
        Assert.Equal(shelf,await Stock(product,1));
        if (shelf < 0) Assert.Equal(1,await Number($"SELECT CAST(needs_count AS int) FROM catalog.products WHERE id={product}"));
    }

    [Fact]
    public async Task A05_A14_ExpiryAndRollback()
    {
        var (product,unitId) = await FreshProduct("F3 hạn");
        await Receive(2,unitId,2,5000,-1);
        await Receive(2,unitId,3,6000,0);
        await Receive(2,unitId,4,7000,1);
        await db.SendAsync(Api,HttpMethod.Post,Move(unitId,8),409);
        await db.SendAsync(Api,HttpMethod.Post,Move(unitId,5),201);
        Assert.Equal(32000,await Number($"SELECT SUM(qty*unit_cost) FROM inventory.stock s JOIN inventory.lots l ON l.id=s.lot_id WHERE s.product_id={product} AND s.location_id=1"));
        await Receive(1,unitId,1,3000,-1);
        var id = Guid.CreateVersion7();
        await db.SendAsync("/api/sales",HttpMethod.Post,new { id,lines=new[] { new { unitId,qty=8 } } },409);
        Assert.Equal(0,await Number($"SELECT COUNT(*) FROM inventory.transfers WHERE sale_id='{id}'"));
        Assert.Equal(0,await Number($"SELECT COUNT(*) FROM sales.sales WHERE id='{id}'"));
        Assert.Equal(4,await Stock(product,2));
        Assert.Equal(6,await Stock(product,1));
    }

    [Fact]
    public async Task A07_SqlFailureRollsBack()
    {
        var (product,unit) = await FreshProduct("UC07 rollback");
        await Receive(2,unit,3,1000,2);
        var requestId = Guid.NewGuid();
        await db.SqlAsync("CREATE TRIGGER inventory.fail_transfer ON inventory.stock_moves AFTER INSERT AS THROW 51008,'Test rollback',1;");
        try { await db.SendAsync(Api,HttpMethod.Post,Move(unit,2,requestId),500); }
        finally { await db.SqlAsync("DROP TRIGGER inventory.fail_transfer"); }
        Assert.Equal(0,await Number($"SELECT COUNT(*) FROM inventory.transfers WHERE request_id='{requestId}'"));
        Assert.Equal(3,await Stock(product,2));
        Assert.Equal(0,await Stock(product,1));
        await db.SendAsync(Api,HttpMethod.Post,Move(unit,2,requestId),201);
    }

    [Theory]
    [InlineData("R1","cash")]
    [InlineData("R2","transfer")]
    public async Task A11_A12_A14_AutoAndCancel(string key,string paymentMethod)
    {
        var product = db.Products[key];
        var unitId = await Milk(product);
        var id = Guid.CreateVersion7();
        var body = new { id,paymentMethod,lines=new[] { new {unitId,qty=3},new {unitId,qty=5} } };
        await db.SendAsync("/api/sales",HttpMethod.Post,body,201);
        if (paymentMethod == "transfer")
        {
            Assert.Equal(12,await Stock(product,2));
            await db.SendAsync($"/api/sales/{id}/confirm-payment",HttpMethod.Post,new {});
            await db.SendAsync($"/api/sales/{id}/confirm-payment",HttpMethod.Post,new {},409);
        }
        await db.SendAsync("/api/sales",HttpMethod.Post,body);
        Assert.Equal(7,await Stock(product,2));
        Assert.Equal(0,await Stock(product,1));
        Assert.Equal(1,await Number($"SELECT COUNT(*) FROM inventory.transfers WHERE sale_id='{id}' AND is_auto=1"));
        Assert.Equal(55000,await Number($"SELECT SUM(cost_total) FROM sales.sale_lines WHERE sale_id='{id}'"));
        await db.SendAsync($"/api/sales/{id}/cancel",HttpMethod.Post,new { reason="UC07" });
        Assert.Equal(8,await Stock(product,1));
        Assert.Equal(7,await Stock(product,2));
    }
}
