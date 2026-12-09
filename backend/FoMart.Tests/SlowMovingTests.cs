using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

// Expected khóa 244f69e; không gọi code feature để tính oracle.
[Collection("ReportWebHosts")]
public sealed class SlowMovingTests(SlowMovingFixture f) : IClassFixture<SlowMovingFixture>
{
    private static int N(JsonNode x,string key)=>x[key]!.GetValue<int>();
    private static string S(JsonNode x,string key)=>x[key]!.GetValue<string>();
    private void Order(JsonNode x,params string[] keys)=>Assert.Equal(keys.Select(k=>f.Products[k]),x["items"]!.AsArray().Select(i=>N(i!,"productId")));
    private static void Counts(JsonNode x,int all,int never,int negative)
    {
        Assert.Equal(all,N(x,"totalCount"));var s=x["summary"]!;Assert.Equal(all,N(s,"productCount"));Assert.Equal(never,N(s,"neverSoldProductCount"));Assert.Equal(negative,N(s,"negativeStockProductCount"));
    }
    [Fact] public Task SM01_Anonymous()=>f.Report(status:401,token:"");
    [Fact] public async Task SM02_Staff(){await f.Data.SqlAsync("UPDATE core.stores SET staff_can_see_cost=1;");await f.Report(status:403,token:f.Data.StaffToken);}
    [Fact] public async Task SM03_F1(){await f.F1();var r=await f.Report();Order(r,"A","I","H","J","L","B","M","P");Counts(r,8,2,1);Assert.Equal("2026-12-03",S(r,"date"));Assert.Equal("2026-11-04",S(r,"windowFrom"));Assert.Equal(30,N(r,"days"));Assert.Equal(1,N(r,"totalPages"));}
    [Fact] public async Task SM04_Cutoff(){await f.Reset();foreach(var k in new[]{"A","B","C"}){await f.Product(k);await f.Stock(k,1);}await f.Sale("A","2026-11-03T16:59:59.999");await f.Sale("B","2026-11-03T17:00:00");await f.Sale("C","2026-11-03T17:00:00.001");Order(await f.Report(),"A");}
    [Fact] public async Task SM05_VietnamDays(){await f.Reset();await f.Product("A");await f.Product("B");await f.Stock("A",1);await f.Stock("B",1);await f.Sale("A","2026-11-01T16:59:59.999");await f.Sale("B","2026-11-01T17:00:00");var r=await f.Report();Assert.Collection(r["items"]!.AsArray(),i=>Assert.Equal(32,N(i!,"idleDays")),i=>Assert.Equal(31,N(i!,"idleDays")));}
    [Fact] public async Task SM06_N1And31(){await f.F1();var a=await f.Report("?days=31");Order(a,"A","I","H","J","L");Counts(a,5,2,1);var b=await f.Report("?days=1");Order(b,"A","I","H","J","L","B","M","P","C");Counts(b,9,2,1);}
    [Fact] public async Task SM07_DefaultAnd365(){await f.Reset();var r=await f.Report();Assert.Equal(30,N(r,"days"));Assert.Equal(1,N(r,"page"));Assert.Equal(25,N(r,"pageSize"));await f.Report("?days=365");}
    [Theory][InlineData("0")][InlineData("-1")][InlineData("366")][InlineData("bad")][InlineData("1.5")]
    public Task SM08_InvalidDays(string n)=>f.Report("?days="+n,status:400);
    [Theory][InlineData("page=0")][InlineData("page=-1")][InlineData("page=bad")][InlineData("pageSize=0")][InlineData("pageSize=26")][InlineData("pageSize=bad")]
    public Task SM09_InvalidPaging(string q)=>f.Report("?"+q,status:400);
    [Fact] public async Task SM10_NeverNew(){await f.Reset();await f.Product("A");await f.Stock("A",2);var i=(await f.Report())["items"]![0]!;Assert.Null(i["lastPaidAt"]);Assert.Null(i["idleDays"]);Assert.Equal("2",S(i,"baseQty"));}
    [Fact] public async Task SM11_NetStock(){await f.F1();var r=await f.Report();var h=r["items"]!.AsArray().Single(i=>N(i!,"productId")==f.Products["H"])!;Assert.Equal("7",S(h,"baseQty"));Assert.True(h["hasNegativeStock"]!.GetValue<bool>());Assert.DoesNotContain(r["items"]!.AsArray(),i=>N(i!,"productId")==f.Products["G"]);}
    [Fact] public async Task SM12_NonPositive(){await f.Reset();foreach(var k in new[]{"A","B","C"})await f.Product(k);await f.Stock("A",-1);await f.Stock("B",1);await f.Stock("B",-1,2);Counts(await f.Report(),0,0,0);}
    [Fact] public async Task SM13_NoMultiplication(){await f.Reset();await f.Product("A");await f.Stock("A",10);await f.Stock("A",14,2);for(var i=0;i<3;i++)await f.Sale("A","2026-11-01T03:00:00");var r=await f.Report();Assert.Single(r["items"]!.AsArray());Assert.Equal("24",S(r["items"]![0]!,"baseQty"));}
    [Fact] public async Task SM14_Metadata(){await f.Reset();await f.Product("A");await f.Product("B");foreach(var k in new[]{"A","B"})await f.Stock(k,1);await f.Data.SqlAsync($"UPDATE catalog.products SET name=N'Tên hiện tại',status='inactive',category_id=NULL WHERE id IN ({f.Products["A"]},{f.Products["B"]}); UPDATE catalog.product_units SET name=N'lon' WHERE product_id={f.Products["A"]};");var r=await f.Report();Order(r,"A","B");Assert.All(r["items"]!.AsArray(),i=>Assert.Equal("Tên hiện tại",S(i!,"name")));Assert.Equal("lon",S(r["items"]![0]!,"baseUnitName"));Assert.Null(r["items"]![0]!["categoryId"]);}
    [Fact] public async Task SM15_States(){await f.F1();var r=await f.Report();Assert.Equal(31,N(r["items"]!.AsArray().Single(i=>N(i!,"productId")==f.Products["L"])!,"idleDays"));Assert.Equal(30,N(r["items"]!.AsArray().Single(i=>N(i!,"productId")==f.Products["M"])!,"idleDays"));}
    [Fact] public async Task SM16_PaidNotCreated(){await f.Reset();await f.Product("A");await f.Stock("A",1);await f.Sale("A","2026-11-01T03:00:00");var r=await f.Report();Order(r,"A");Assert.Equal(32,N(r["items"]![0]!,"idleDays"));}
    [Fact] public async Task SM17_PaymentMethods(){await f.Reset();foreach(var k in new[]{"A","B","C"}){await f.Product(k);await f.Stock(k,1);}await f.Sale("A","2026-12-03T03:00:00",method:"cash");await f.Sale("B","2026-12-03T03:00:00",method:"transfer");await f.Sale("C","2026-12-03T03:00:00","pending_payment","transfer");Order(await f.Report(),"C");}
    [Fact] public async Task SM18_ZeroMoneyNullQty(){await f.Reset();await f.Product("A");await f.Stock("A",1);await f.Sale("A","2026-12-03T03:00:00");await f.Data.SqlAsync($"UPDATE sales.sale_lines SET base_qty=NULL WHERE product_id={f.Products["A"]};");Counts(await f.Report(),0,0,0);}
    [Fact] public async Task SM19_Undeclared(){await f.Reset();await f.Product("A");await f.Stock("A",1);await f.Data.LineAsync(null,100,null,"2026-12-03T03:00:00");var r=await f.Report();Order(r,"A");Assert.Null(r["items"]![0]!["lastPaidAt"]);}
    [Fact] public async Task SM20_Empty(){await f.Reset();var r=await f.Report();Counts(r,0,0,0);Assert.Empty(r["items"]!.AsArray());Assert.Equal(0,N(r,"totalPages"));}
    [Fact] public async Task SM21_OnlyNever(){await f.Reset();foreach(var k in new[]{"A","B"}){await f.Product(k);await f.Stock(k,1);}var r=await f.Report();Order(r,"A","B");Counts(r,2,2,0);Assert.All(r["items"]!.AsArray(),i=>Assert.Null(i!["idleDays"]));}
    [Fact] public async Task SM22_Pagination(){await f.Reset();for(var i=0;i<26;i++){await f.Product("K"+i);await f.Stock("K"+i,1);}var a=await f.Report();Counts(a,26,26,0);Assert.Equal(25,a["items"]!.AsArray().Count);var b=await f.Report("?page=2");Assert.Equal(f.Products["K25"],N(Assert.Single(b["items"]!.AsArray())!,"productId"));Counts(b,26,26,0);Assert.Empty((await f.Report("?page=3"))["items"]!.AsArray());Assert.Equal(26,(await f.Report("?pageSize=50"))["items"]!.AsArray().Count);}
    [Fact] public async Task SM23_SortDateThenId(){await f.Reset();await f.Product("A");await f.Product("B");await f.Stock("A",1);await f.Stock("B",100);await f.Sale("A","2026-11-01T15:00:00");await f.Sale("B","2026-10-31T17:00:00");Order(await f.Report(),"A","B");}
    [Fact] public async Task SM24_BigInt(){await f.Reset();await f.Product("A");await f.Stock("A",2000000000);await f.Stock("A",2000000000,2);Assert.Equal("4000000000",S((await f.Report())["items"]![0]!,"baseQty"));Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());}
    [Fact] public async Task SM25_InventoryOperationsDoNotResetLastSale()
    {
        await f.Reset();await f.Product("A");await f.Stock("A",1);await f.Sale("A","2026-11-01T03:00:00");
        var receipt=await f.Data.SendAsync("/api/goods-receipts",HttpMethod.Post,new{locationId=2,lines=new[]{new{unitId=f.Units["A"],qty=3,unitPrice=10}}},201);
        await f.Data.SendAsync($"/api/goods-receipts/{receipt!["id"]}/complete",HttpMethod.Post,new{confirmExpiryWarning=true});
        var item=(await f.Report())["items"]![0]!;Assert.Equal("4",S(item,"baseQty"));Assert.Equal(32,N(item,"idleDays"));
        var count=await f.Data.SendAsync("/api/stock-counts",HttpMethod.Post,new{scopeType="location",locationId=1},201);var countId=N(count!,"id");
        await f.Data.SendAsync($"/api/stock-counts/{countId}/lines",HttpMethod.Put,new{productId=f.Products["A"],locationId=1,countedQty=2});
        var submitted=await f.Data.SendAsync($"/api/stock-counts/{countId}/submit",HttpMethod.Post,new{skipUncounted=true});var line=submitted!["lines"]!.AsArray().Single(l=>N(l!,"productId")==f.Products["A"])!;
        await f.Data.SendAsync($"/api/stock-counts/{countId}/approve",HttpMethod.Post,new{lines=new[]{new{lineId=N(line,"id"),reason="other",adjustUnitCost=10}}});
        item=(await f.Report())["items"]![0]!;Assert.Equal("5",S(item,"baseQty"));Assert.Equal(32,N(item,"idleDays"));
        await f.Data.SendAsync("/api/disposals",HttpMethod.Post,new{lines=new[]{new{productId=f.Products["A"],locationId=2,baseQty=1,reason="other"}}},201);
        item=(await f.Report())["items"]![0]!;Assert.Equal("4",S(item,"baseQty"));Assert.Equal(32,N(item,"idleDays"));
        // Chưa có transfer API; dựng chứng từ thật cùng hai stock_moves trong transaction fixture.
        await f.Data.SqlAsync($"""
            BEGIN TRANSACTION;
            DECLARE @transfer INT,@transferLine INT,@lot INT;
            SELECT TOP(1) @lot=lot_id FROM inventory.stock WHERE product_id={f.Products["A"]} AND location_id=2 AND qty>0 ORDER BY lot_id;
            INSERT inventory.transfers(from_location_id,to_location_id,created_by,note) VALUES(2,1,{f.Data.OwnerId},N'SM25 transfer fixture'); SET @transfer=SCOPE_IDENTITY();
            INSERT inventory.transfer_lines(transfer_id,product_id,base_qty) VALUES(@transfer,{f.Products["A"]},1); SET @transferLine=SCOPE_IDENTITY();
            INSERT inventory.stock_moves(product_id,lot_id,location_id,qty_change,unit_cost,doc_type,transfer_line_id,user_id)
              SELECT {f.Products["A"]},@lot,2,-1,unit_cost,'transfer_out',@transferLine,{f.Data.OwnerId} FROM inventory.lots WHERE id=@lot;
            INSERT inventory.stock_moves(product_id,lot_id,location_id,qty_change,unit_cost,doc_type,transfer_line_id,user_id)
              SELECT {f.Products["A"]},@lot,1,1,unit_cost,'transfer_in',@transferLine,{f.Data.OwnerId} FROM inventory.lots WHERE id=@lot;
            COMMIT;
            """);
        item=(await f.Report())["items"]![0]!;Assert.Equal("4",S(item,"baseQty"));Assert.Equal(32,N(item,"idleDays"));
        Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }
    [Fact] public async Task SM26_CancelRecentRealSale(){await f.Reset();await f.Product("A");await f.Stock("A",3);var sale=await f.Data.SendAsync("/api/sales",HttpMethod.Post,new{id=Guid.CreateVersion7(),paymentMethod="cash",lines=new[]{new{unitId=f.Units["A"],qty=1}}},201);await f.Data.SqlAsync($"UPDATE sales.sales SET paid_at='2026-12-03T03:00:00' WHERE id='{sale!["id"]}';");Counts(await f.Report(),0,0,0);await f.Data.SendAsync($"/api/sales/{sale["id"]}/cancel",HttpMethod.Post,new{reason="SM26 fixture"});var r=await f.Report();Counts(r,1,1,0);Assert.Equal("3",S(r["items"]![0]!,"baseQty"));}
    [Fact] public async Task SM27_Future(){await f.Reset();await f.Product("A");await f.Stock("A",1);await f.Sale("A","2026-12-03T05:00:00.001");var r=await f.Report();Counts(r,1,1,0);await f.Sale("A","2026-12-03T05:00:00");Counts(await f.Report(),0,0,0);}
    [Fact] public async Task SM28_ReadOnly(){await f.F1();var before=await f.Audit();await f.Report();Assert.Equal(before,await f.Audit());Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());}
    [Fact] public async Task SM29_CommitBarrier()
    {
        await f.Reset();foreach(var k in new[]{"A","B"}){await f.Product(k);await f.Stock(k,1);}
        var sale=await f.Sale("B","2026-12-03T03:00:00");
        await using var c=new SqlConnection(f.Data.ConnectionString);await c.OpenAsync();await using var tx=(SqlTransaction)await c.BeginTransactionAsync();
        await using var command=new SqlCommand($"SET QUOTED_IDENTIFIER ON; UPDATE sales.sales SET status='cancelled',cancelled_by={f.Data.OwnerId},cancelled_at=SYSUTCDATETIME(),cancel_reason=N'SM29 fixture' WHERE id='{sale}'; {f.StockSql("A",3)}",c,tx);await command.ExecuteNonQueryAsync();
        var before=await f.Report();Order(before,"A");Counts(before,1,1,0);Assert.Equal("1",S(before["items"]![0]!,"baseQty"));
        await tx.CommitAsync();var after=await f.Report();Order(after,"A","B");Counts(after,2,2,0);Assert.Equal("4",S(after["items"]![0]!,"baseQty"));Assert.Null(after["items"]![1]!["lastPaidAt"]);
    }
    [Theory][InlineData("2024-03-01T05:00:00Z","2024-02-28T17:00:00",1,"2024-03-01","2024-03-01")][InlineData("2027-01-01T05:00:00Z","2026-12-01T05:00:00",31,"2027-01-01","2026-12-03")]
    public async Task SM30_Calendar(string now,string last,int idle,string date,string window){await f.Reset();f.Clock.Now=DateTimeOffset.Parse(now,System.Globalization.CultureInfo.InvariantCulture);await f.Product("A");await f.Stock("A",1);await f.Sale("A",last);var r=await f.Report(idle==1?"?days=1":"");Assert.Equal(date,S(r,"date"));Assert.Equal(window,S(r,"windowFrom"));Assert.Equal(idle,N(r["items"]![0]!,"idleDays"));Assert.Equal(f.Clock.Now,DateTimeOffset.Parse(S(r,"updatedAt"),System.Globalization.CultureInfo.InvariantCulture));Assert.EndsWith("Z",S(r["items"]![0]!,"lastPaidAt"));}
}
