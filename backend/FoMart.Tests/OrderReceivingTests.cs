using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Xunit;

namespace FoMart.Tests;

// UC-04, 136bf75. HTTP thật qua TestServer, JWT và SQL Server tạm.
[Collection("ReportWebHosts")]
public sealed class OrderReceivingTests(PurchaseOrderFixture f) : IClassFixture<PurchaseOrderFixture>
{
    static readonly string[] AllowedFields = ["code","createdAt","id","lineCount","status","supplierId","supplierName"];
    static readonly int[] RaceResults = [200,409];
    const string Root = "/api/goods-receipts";
    int Can => f.Seed.Host.Units["A"];
    int Bag => f.Seed.Host.Units["C"];
    static int Id(JsonNode n) => n["id"]!.GetValue<int>();
    static int Num(JsonNode n, string field) => n[field]!.GetValue<int>();
    static JsonNode Comparison(JsonNode receipt) => receipt["reconciliation"] ?? throw new Xunit.Sdk.XunitException("Missing reconciliation");
    static JsonNode Row(JsonNode receipt, int i = 0) => Comparison(receipt)["lines"]![i]!;
    static string Version(JsonNode receipt) => Comparison(receipt)["reviewVersion"]!.GetValue<string>();
    static string Path(JsonNode r) => "/" + Id(r);
    static object Line(int unitId, int qty, long? unitPrice = 5000, string? expiryDate = null, string? lotNo = null)
        => new { unitId, qty, unitPrice, expiryDate, lotNo };

    async Task<JsonNode> Call(int expected, string path = "", object? body = null, string? token = null, string? method = null)
    {
        using var req = new HttpRequestMessage(new HttpMethod(method ?? (body == null ? "GET" : "POST")), Root + path);
        if (token != "") req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token ?? f.Db.OwnerToken);
        if (body != null) req.Content = JsonContent.Create(body);
        using var res = await f.Seed.Host.TestClient.SendAsync(req);
        var text = await res.Content.ReadAsStringAsync();
        Assert.True((int)res.StatusCode == expected, $"{req.Method} {path} expected {expected}, got {(int)res.StatusCode} {text[..Math.Min(160,text.Length)]}");
        if (expected == 401 || expected == 403) return new JsonObject();
        var envelope = JsonNode.Parse(text)!;
        Assert.Equal(expected, Num(envelope,"statusCode"));
        return envelope["dataResponse"] ?? new JsonObject();
    }

    async Task<int> Order()
    {
        f.Seed.Host.Clock.Now = new DateTimeOffset(2026,12,13,5,0,0,TimeSpan.Zero);
        await f.Db.SqlAsync($"UPDATE catalog.products SET track_expiry=1 WHERE id={f.Noodles}; UPDATE core.stores SET expiry_warn_days=7,staff_can_see_cost=0;");
        return Id(await f.Post(f.F1()));
    }
    Task<JsonNode> Draft(int purchaseOrderId, params object[] lines) => Call(201, body:new { purchaseOrderId, lines });
    Task<JsonNode> First(int id) => Draft(id, Line(f.Pack,2,31000), Line(Can,3), Line(f.Box,1,150000,"2027-03-01","L1"));
    Task<JsonNode> Second(int id) => Call(201, body:new { purchaseOrderId=id,locationId=1,
        lines=new[] {Line(Can,9), Line(Bag,10,5000,"2027-03-02","L2"), Line(Bag,20,5000,"2027-03-03","L3")} });
    Task<JsonNode> Finish(JsonNode r,int status=200,bool over=false,bool expiry=false) =>
        Call(status,Path(r)+"/complete",new {reviewVersion=Version(r),confirmOverage=over,confirmExpiryWarning=expiry});
    Task<JsonNode> Cancel(JsonNode r,int status=200,string? token=null) =>
        Call(status,Path(r)+"/cancel",new {reason="Nhập nhầm"},token);
    Task<int> Stock(int product,int location) => f.Number($"SELECT COALESCE(SUM(qty),0) FROM inventory.stock WHERE product_id={product} AND location_id={location}");
    async Task Check(int order,string status,int cam,int mi)
    {
        Assert.Empty((await f.Db.SendAsync("/api/stock/ledger-check"))!.AsArray());
        var o=await f.Expect(200,"/"+order);
        Assert.Equal(status,o["status"]!.ToString());
        var c=o["lines"]![0]!;
        Assert.Equal(cam,Num(c,"receivedBaseQty"));
        Assert.Equal(cam/6,Num(c,"receivedQty"));
        Assert.Equal(cam%6,Num(c,"remainderBaseQty"));
        Assert.Equal(mi,Num(o["lines"]![1]!,"receivedBaseQty"));
    }

    [Fact] public async Task A01_A02_StaffProjection()
    {
        var id=await Order();
        await Call(401,"/open-orders",token:"");
        await f.Expect(403,"/"+id,token:f.Db.StaffToken);
        var page=await Call(200,"/open-orders?supplierId="+f.An,token:f.Db.StaffToken);
        Assert.NotEmpty(page["items"]!.AsArray());
        foreach(var item in page["items"]!.AsArray())
            Assert.Equal(AllowedFields,item!.AsObject().Select(k=>k.Key).Order());
    }

    [Fact] public async Task A03_Paging()
    {
        int supplier=await f.Number("INSERT catalog.suppliers(name) VALUES('Page'); SELECT CAST(SCOPE_IDENTITY() AS int)");
        var ids=new List<int>();
        for(int i=0;i<26;i++) { var b=f.F1(); b["supplierId"]=supplier; ids.Add(Id(await f.Post(b))); }
        ids.Reverse();
        for(int page=1;page<=3;page++)
        {
            var data=await Call(200,$"/open-orders?supplierId={supplier}&page={page}");
            Assert.Equal(26,Num(data,"totalCount"));
            Assert.Equal(ids.Skip((page-1)*25).Take(25),data["items"]!.AsArray().Select(n=>Id(n!)));
        }
    }

    [Theory][InlineData("page=0")][InlineData("page=1.2")][InlineData("supplierId=-1")]
    public Task A04_Invalid(string query) => Call(400,"/open-orders?"+query);

    [Fact] public async Task A04_A06_A08_LinkValidation()
    {
        await Call(400,body:new {purchaseOrderId=-1});
        await Call(404,body:new {purchaseOrderId=int.MaxValue});
        await Call(409,body:new {purchaseOrderId=await f.Legacy(f.Pack,f.Orange,f.An)});
        var id=await Order();
        await Call(400,body:new {purchaseOrderId=id,supplierId=f.Binh});
        var draft=await Draft(id);
        await Call(400,Path(draft),new {supplierId=f.Binh,locationId=1},method:"PUT");
        await f.Db.SqlAsync($"UPDATE purchasing.purchase_order_lines SET received_qty=2 WHERE purchase_order_id={id}");
        await Call(409,body:new {purchaseOrderId=id});
    }

    [Fact] public async Task A05_A07_A09_A10_A11_Draft()
    {
        var id=await Order();
        var r=await Draft(id);
        Assert.Equal(f.An,Num(r,"supplierId"));
        Assert.Equal(2,Num(r,"locationId"));
        Assert.Empty(r["lines"]!.AsArray());
        Assert.Equal(24,Num(Row(r),"shortageBaseQty"));
        Assert.Equal(60,Num(Row(r,1),"shortageBaseQty"));
        var path=Path(r);
        var unlinked=await Call(200,path+"/order",new {purchaseOrderId=(int?)null},method:"PUT");
        Assert.Null(unlinked["reconciliation"]);
        Assert.Equal(f.An,Num(unlinked,"supplierId"));
        await Call(200,path+"/order",new {purchaseOrderId=id},method:"PUT");
        await Call(400,path+"/lines",Line(f.Four,1));
        await Call(201,path+"/lines",Line(f.Pack,2));
        await Call(409,path+"/order",new {purchaseOrderId=(int?)null},method:"PUT");
        var updated=await Call(201,path+"/lines",Line(Can,3));
        Assert.Equal(15,Num(Row(updated),"receiptBaseQty"));
        var line=path+"/lines/"+Id(updated["lines"]![1]!);
        await Call(400,line,Line(f.Four,2),method:"PUT");
        Assert.Equal(16,Num(Row(await Call(200,line,Line(Can,4),method:"PUT")),"receiptBaseQty"));
        Assert.Equal(12,Num(Row(await Call(200,line,method:"DELETE")),"receiptBaseQty"));
        await Call(200,path,method:"DELETE");
        await Check(id,"ordered",0,0);
    }

    [Fact] public async Task A09_A12_A13_Bounds()
    {
        var id=await Order();
        foreach(var line in new[]{ Line(f.Four,1),Line(f.Pack,int.MaxValue),Line(Can,0),Line(Can,-1),Line(f.Box,1) })
            await Call(400,body:new {purchaseOrderId=id,lines=new[]{line}});
        await Call(400,body:new {purchaseOrderId=id,lines=Enumerable.Repeat(Line(Can,1),501)});
        Assert.Equal(500,Num(Row(await Draft(id,Enumerable.Repeat(Line(Can,1),500).ToArray())),"receiptBaseQty"));
    }

    [Fact] public async Task A14_A15_Staff()
    {
        var id=await Order();
        await Call(403,body:new {purchaseOrderId=id,lines=new[]{Line(Can,2)}},token:f.Db.StaffToken);
        var r=await Call(201,body:new {purchaseOrderId=id,lines=new[]{Line(Can,2,null)}},token:f.Db.StaffToken);
        Assert.Null(r["total"]);
        Assert.Null(r["lines"]![0]!["unitPrice"]);
        await Finish(r,409);
        var path=Path(r)+"/lines/"+Id(r["lines"]![0]!);
        await Call(200,path,Line(Can,2),method:"PUT");
        await Call(200,path,Line(Can,3,null),f.Db.StaffToken,"PUT");
        Assert.Equal(15000,Num(await Call(200,Path(r)),"total"));
        await Call(200,path,Line(f.Pack,1,null),f.Db.StaffToken,"PUT");
        Assert.Equal(1,Num(await Call(200,Path(r)),"missingPriceLines"));
    }

    [Fact] public async Task A16_A21_IndependentWarnings()
    {
        var id=await Order();
        var r=await Draft(id,Line(f.Box,3,150000,"2026-12-15"));
        await Finish(r,409,true);
        await Finish(r,409,false,true);
        await Check(id,"ordered",0,0);
        await Finish(r,200,true,true);
        await Check(id,"partial",0,90);
    }

    [Fact] public async Task A17_A18_A23_A24_A31_TwoTrips()
    {
        var id=await Order();
        int a=await Stock(f.Orange,2), b=await Stock(f.Noodles,2);
        int c=await Stock(f.Orange,1), d=await Stock(f.Noodles,1);
        var msg=(await f.Expect(200,"/"+id))["message"]!.ToString();
        var one=await Finish(await First(id));
        Assert.Equal(227000,Num(one,"total"));
        Assert.Equal(5166.6667m,one["lines"]![0]!["baseUnitCost"]!.GetValue<decimal>());
        await Check(id,"partial",15,30);
        Assert.Equal(a+15,await Stock(f.Orange,2));
        Assert.Equal(b+30,await Stock(f.Noodles,2));
        var two=await Finish(await Second(id));
        Assert.Equal(195000,Num(two,"total"));
        Assert.Equal(3,two["lines"]!.AsArray().Select(x=>Num(x!,"lotId")).Distinct().Count());
        await Check(id,"received",24,60);
        Assert.Equal(c+9,await Stock(f.Orange,1));
        Assert.Equal(d+30,await Stock(f.Noodles,1));
        Assert.Equal(24,Num(Row(await Call(200,Path(one))),"projectedBaseQty"));
        await Call(409,body:new {purchaseOrderId=id});
        await Cancel(one,403,f.Db.StaffToken);
        await Cancel(one);
        await Check(id,"partial",9,30);
        await Cancel(two);
        await Cancel(two,409);
        await Check(id,"ordered",0,0);
        Assert.Equal(a,await Stock(f.Orange,2));
        Assert.Equal(b,await Stock(f.Noodles,2));
        Assert.Equal(c,await Stock(f.Orange,1));
        Assert.Equal(d,await Stock(f.Noodles,1));
        Assert.Equal(msg,(await f.Expect(200,"/"+id))["message"]!.ToString());
    }

    [Fact] public async Task A19_A20_Overage()
    {
        var id=await Order();
        await Finish(await First(id));
        var r=await Draft(id,Line(Can,11));
        Assert.Equal(2,Num(Row(r),"excessBaseQty"));
        Assert.Equal(30,Num(Row(r,1),"shortageBaseQty"));
        await Finish(r,409);
        await Finish(r,200,true);
        await Check(id,"partial",26,30);
        await Finish(await Draft(id,Line(Bag,30,5000,"2027-03-01")));
        await Check(id,"received",26,60);
    }

    [Fact] public async Task A22_Direct()
    {
        var id=await Order();
        var r=await Call(201,body:new {supplierId=f.An,lines=new[]{Line(Can,1)}});
        Assert.Null(r["reconciliation"]);
        await Call(200,Path(r)+"/complete",new {});
        await Check(id,"ordered",0,0);
    }

    [Theory][InlineData(true)][InlineData(false)]
    public async Task A26_A27_Races(bool same)
    {
        var id=await Order();
        var first=await Draft(id,Line(Can,15));
        var second=same ? first : await Draft(id,Line(Can,15));
        var results=await Task.WhenAll(new[]{first,second}.Select(async r=>{
            using var req=new HttpRequestMessage(HttpMethod.Post,Root+Path(r)+"/complete");
            req.Headers.Authorization=new AuthenticationHeaderValue("Bearer",f.Db.OwnerToken);
            req.Content=JsonContent.Create(new {reviewVersion=Version(r)});
            using var response=await f.Seed.Host.TestClient.SendAsync(req);
            return (int)response.StatusCode;
        }));
        Assert.Equal(RaceResults,results.Order());
        await Check(id,"partial",15,0);
    }

    [Fact] public async Task A28_Stale()
    {
        var r=await Draft(await Order(),Line(Can,3));
        await Call(409,Path(r)+"/complete",new {});
        await Call(200,Path(r)+"/lines/"+Id(r["lines"]![0]!),Line(Can,3,6000),method:"PUT");
        await Finish(r,409,true,true);
        Assert.Equal("draft",(await Call(200,Path(r)))["status"]!.ToString());
    }

    [Fact] public async Task A25_UsedLot()
    {
        int id=await Order();
        await Finish(await First(id));
        var r=await Finish(await Second(id));
        var sale=await f.Seed.Host.Sale("A","2026-12-13T06:00:00");
        await f.Db.SqlAsync($"""
            INSERT inventory.stock_moves(product_id,lot_id,location_id,qty_change,unit_cost,doc_type,sale_line_id,user_id)
            SELECT {f.Orange},{r["lines"]![0]!["lotId"]},1,-1,5000,'sale',id,{f.Db.OwnerId}
            FROM sales.sale_lines WHERE sale_id='{sale}';
            """);
        await Cancel(r,409);
        await Check(id,"received",24,60);
    }

    [Fact] public async Task A29_CancelVersusComplete()
    {
        int id=await Order();
        var one=await Finish(await First(id));
        var two=await Second(id);
        var cancel=Cancel(one);
        using var req=new HttpRequestMessage(HttpMethod.Post,Root+Path(two)+"/complete");
        req.Headers.Authorization=new AuthenticationHeaderValue("Bearer",f.Db.OwnerToken);
        req.Content=JsonContent.Create(new {reviewVersion=Version(two)});
        using var result=await f.Seed.Host.TestClient.SendAsync(req);
        await cancel;
        if ((int)result.StatusCode==200) await Check(id,"partial",9,30);
        else
        {
            Assert.Equal(409,(int)result.StatusCode);
            await Check(id,"ordered",0,0);
        }
    }

    [Fact] public async Task A32_AppRoleAndSqlTotals()
    {
        var id=await Order();
        await Finish(await First(id));
        await f.Db.SqlAsync($"""
            CREATE USER receive_test WITHOUT LOGIN;
            ALTER ROLE fomart_app ADD MEMBER receive_test;
            EXECUTE AS USER='receive_test';
            BEGIN TRANSACTION;
            UPDATE purchasing.purchase_orders SET status='partial' WHERE id={id};
            UPDATE purchasing.purchase_order_lines SET received_qty=2 WHERE purchase_order_id={id} AND product_id={f.Orange};
            IF (SELECT SUM(rl.base_qty) FROM purchasing.goods_receipts g JOIN purchasing.receipt_lines rl ON g.id=rl.receipt_id
                WHERE g.purchase_order_id={id} AND g.status='completed' AND rl.product_id={f.Orange})<>15
                THROW 51160,'Invalid received amount',1;
            IF HAS_PERMS_BY_NAME('purchasing.purchase_order_line_snapshots','OBJECT','UPDATE')<>0
                THROW 51161,'Unexpected snapshot permission',1;
            ROLLBACK;
            REVERT;
            """);
    }

    [Fact] public async Task A30_Rollback()
    {
        int id=await Order();
        var r=await First(id);
        await f.Db.SqlAsync("CREATE TRIGGER purchasing.test_block_progress ON purchasing.purchase_order_lines AFTER UPDATE AS THROW 51150,'test',1;");
        try { await Finish(r,500); }
        finally { await f.Db.SqlAsync("DROP TRIGGER purchasing.test_block_progress"); }
        await Check(id,"ordered",0,0);
        Assert.Equal("draft",(await Call(200,Path(r)))["status"]!.ToString());
        await Finish(r);
        await Check(id,"partial",15,30);
        await f.Db.SqlAsync("CREATE TRIGGER purchasing.test_block_cancel ON purchasing.purchase_order_lines AFTER UPDATE AS THROW 51151,'test',1;");
        try { await Cancel(r,500); }
        finally { await f.Db.SqlAsync("DROP TRIGGER purchasing.test_block_cancel"); }
        await Check(id,"partial",15,30);
        await Cancel(r);
        await Check(id,"ordered",0,0);
    }
}
