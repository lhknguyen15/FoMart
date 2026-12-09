using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

// Expected tính tay ở docs/inventory-value-test-plan.md, khóa trước implementation.
[Collection("ReportWebHosts")]
[System.Diagnostics.CodeAnalysis.SuppressMessage("Performance", "CA1861:Avoid constant arrays as arguments", Justification = "Expected arrays là oracle cục bộ đọc cùng assertion, không phải hot path production.")]
public sealed class InventoryValueTests(InventoryValueFixture f) : IClassFixture<InventoryValueFixture>
{
    static int N(JsonNode x,string k)=>x[k]!.GetValue<int>();
    static string S(JsonNode x,string k)=>x[k]!.GetValue<string>();
    static JsonArray Items(JsonNode r)=>r["items"]!.AsArray();
    static void Value(JsonNode t,string known,string? full) { Assert.Equal(known,S(t,"knownValue"));Assert.Equal(full,t["value"]?.GetValue<string>());Assert.Equal(full is not null,t["isComplete"]!.GetValue<bool>()); }
    JsonNode Product(JsonNode r,string k)=>Items(r).Single(x=>N(x!,"id")==f.Products[k])!;
    static void Global(JsonNode r) {var t=r["summary"]!;Value(t,"6902",null);Assert.Equal(11,N(t,"stockRowCount"));Assert.Equal(6,N(t,"productCount"));Assert.Equal(4,N(t,"unknownStockRowCount"));Assert.Equal(3,N(t,"unknownProductCount"));Assert.Equal(4,N(t,"negativeStockRowCount"));Assert.Equal("0",S(r,"knownValueAdjustment"));}
    [Fact] public Task IV01_Anonymous()=>f.Report(status:401,token:"");
    [Fact] public async Task IV02_Staff(){await f.Data.SqlAsync("UPDATE core.stores SET staff_can_see_cost=1;");await f.Report(status:403,token:f.Data.StaffToken);}
    [Fact] public async Task IV03_F1(){await f.F1();var r=await f.Report();Global(r);Assert.Equal(new[]{"A","B","C","D","E","H"}.Select(k=>f.Products[k]),Items(r).Select(i=>N(i!,"id")));Assert.Equal(new[]{"6","3","4","-1","0","0"},Items(r).Select(i=>S(i!,"baseQty")));Assert.Equal(new[]{"6202","2500","0","-2000","200","0"},Items(r).Select(i=>S(i!["totals"]!,"knownValue")));Assert.Equal("product",S(r,"groupBy"));Assert.Equal(1,N(r,"totalPages"));}
    [Fact] public async Task IV04_Locations(){await f.F1();var r=await f.Report("?groupBy=location");Global(r);Assert.Equal(new[]{1,2},Items(r).Select(i=>N(i!,"id")));Assert.Equal(new[]{"1201","5701"},Items(r).Select(i=>S(i!["totals"]!,"knownValue")));Assert.Equal(new[]{6,4},Items(r).Select(i=>N(i!["totals"]!,"productCount")));Assert.All(Items(r),i=>{Assert.Null(i!["baseQty"]);Assert.Null(i["baseUnitName"]);Assert.Null(i["totals"]!["value"]);});}
    [Fact] public async Task IV05_Categories(){await f.F1();var r=await f.Report("?groupBy=category");Global(r);Assert.Equal(new[]{"uncategorized","category","category"},Items(r).Select(i=>S(i!,"kind")));Assert.Null(Items(r)[0]!["id"]);Assert.Equal(new[]{"0","6402","500"},Items(r).Select(i=>S(i!["totals"]!,"knownValue")));Value(Items(r)[0]!["totals"]!,"0","0");Assert.Equal(new[]{0,1,3},Items(r).Select(i=>N(i!["totals"]!,"unknownStockRowCount")));}
    [Fact] public async Task IV06_ZeroExcluded(){await f.F1();var r=await f.Report();Assert.DoesNotContain(Items(r),i=>N(i!,"id")==f.Products["F"]||N(i!,"id")==f.Products["G"]);Global(r);}
    [Fact] public async Task IV07_Negative(){await f.F1();var i=Product(await f.Report(),"D");Assert.Equal("-1",S(i,"baseQty"));Value(i["totals"]!,"-2000","-2000");}
    [Fact] public async Task IV08_NetZero(){await f.F1();var r=await f.Report();foreach(var k in new[]{"E","H"}){var i=Product(r,k);Assert.Equal("0",S(i,"baseQty"));Assert.Null(i["totals"]!["value"]);}Assert.Equal(2,N(Product(r,"H")["totals"]!,"unknownStockRowCount"));}
    [Fact] public async Task IV09_ZeroVersusUnknown(){await f.F1();var r=await f.Report();Value(Product(r,"C")["totals"]!,"0","0");Value(Product(r,"H")["totals"]!,"0",null);}
    [Fact] public async Task IV10_Mixed(){await f.F1();Value(Product(await f.Report(),"B")["totals"]!,"2500",null);}
    [Fact] public async Task IV11_MultipleLots(){await f.F1();var i=Product(await f.Report(),"A");Assert.Equal("6",S(i,"baseQty"));Value(i["totals"]!,"6202","6202");Assert.Equal(3,N(i["totals"]!,"stockRowCount"));}
    [Fact] public async Task IV12_NoDocumentMultiplication(){await f.Reset();await f.Product("A");await f.Stock("A",10,2);for(int i=0;i<3;i++)await f.Data.SendAsync("/api/sales",HttpMethod.Post,new{id=Guid.CreateVersion7(),paymentMethod="cash",lines=new[]{new{unitId=f.Seed.Units["A"],qty=1}}},201);var r=await f.Report();Value(r["summary"]!,"14","14");Assert.Equal(1,N(r["summary"]!,"stockRowCount"));}
    [Theory][InlineData(1,"2","1","-1")][InlineData(-1,"-2","-1","1")]
    public async Task IV13_14_Rounding(int qty,string total,string group,string adjust){await f.Reset();foreach(var k in new[]{"A","B","C"}){await f.Product(k);await f.Stock(k,qty,.5m);}var r=await f.Report();Value(r["summary"]!,total,total);Assert.All(Items(r),i=>Value(i!["totals"]!,group,group));Assert.Equal(adjust,S(r,"knownValueAdjustment"));}
    [Fact] public async Task IV14_NoNegativeZero(){await f.Reset();await f.Product("A");await f.Stock("A",-1,.4m);Value((await f.Report())["summary"]!,"0","0");}
    [Fact] public async Task IV15_Metadata()
    {
        await f.F1();
        await f.Data.SqlAsync($"UPDATE catalog.products SET name=N'Tên hiện tại',category_id=(SELECT id FROM catalog.categories WHERE name=N'Đồ uống') WHERE id={f.Products["D"]}; UPDATE catalog.product_units SET name=N'lon' WHERE product_id={f.Products["D"]};");
        var r=await f.Report();Global(r);Assert.Equal("Tên hiện tại",S(Product(r,"D"),"name"));Assert.Equal("lon",S(Product(r,"D"),"baseUnitName"));
        var categories=await f.Report("?groupBy=category");Global(categories);
        Assert.Equal("4402",S(Items(categories)[1]!["totals"]!,"knownValue"));Assert.Equal("2500",S(Items(categories)[2]!["totals"]!,"knownValue"));
    }
    [Fact] public async Task IV16_CurrentPrices(){await f.Reset();await f.Product("A");await f.Stock("A",2,3.25m);await f.Data.SqlAsync($"UPDATE catalog.product_units SET sale_price=999999 WHERE product_id={f.Products["A"]};");Value((await f.Report())["summary"]!,"7","7");}
    [Theory][InlineData(false,"9007199254800001","4000000001")][InlineData(true,"19999999999999800000","2000000000")]
    public async Task IV17_Large(bool long64,string money,string qty){await f.Reset();await f.Product("A");await f.Stock("A",2000000000,long64?9999999999.9999m:2251799.8137m);if(!long64){await f.Stock("A",2000000000,2251799.8137m);await f.Stock("A",1);}var r=await f.Report();Value(r["summary"]!,money,money);Assert.Equal(qty,S(Assert.Single(Items(r))!,"baseQty"));}
    [Fact] public async Task IV18_Empty(){await f.Reset();foreach(var mode in new[]{"product","location","category"}){var r=await f.Report("?groupBy="+mode);Value(r["summary"]!,"0","0");Assert.Equal(0,N(r,"totalCount"));Assert.Equal(0,N(r,"totalPages"));Assert.Empty(Items(r));Assert.Equal("0",S(r,"knownValueAdjustment"));}}
    [Fact] public async Task IV19_UnknownOnly(){await f.Reset();await f.Product("A");await f.Stock("A",-1,null);var r=await f.Report();Value(r["summary"]!,"0",null);Assert.Single(Items(r));}
    [Theory][InlineData("bad")][InlineData("")][InlineData("Product")]
    public Task IV20_InvalidGroup(string q)=>f.Report("?groupBy="+q,status:400);
    [Theory][InlineData("page=0")][InlineData("page=-1")][InlineData("page=bad")][InlineData("page=2147483648")][InlineData("pageSize=0")][InlineData("pageSize=26")][InlineData("pageSize=bad")]
    public Task IV21_InvalidPaging(string q)=>f.Report("?"+q,status:400);
    [Fact] public async Task IV22_Paging(){await f.Reset();for(int i=0;i<26;i++){await f.Product("K"+i);await f.Stock("K"+i,1);}foreach(var (q,count) in new[]{("",25),("?page=2",1),("?page=3",0),("?pageSize=50",26)}){var r=await f.Report(q);Assert.Equal(count,Items(r).Count);Assert.Equal(26,N(r,"totalCount"));Value(r["summary"]!,"26","26");Assert.Equal("0",S(r,"knownValueAdjustment"));}}
    [Fact] public async Task IV23_ViewAdjustment(){await f.Reset();foreach(var k in new[]{"A","B","C"}){await f.Product(k);await f.Stock(k,1,.5m);}foreach(var mode in new[]{"product","location","category"}){var r=await f.Report("?groupBy="+mode);Value(r["summary"]!,"2","2");Assert.Equal(mode=="product"?"-1":"0",S(r,"knownValueAdjustment"));var empty=await f.Report("?groupBy="+mode+"&page=3");Assert.Empty(Items(empty));Assert.Equal(S(r,"knownValueAdjustment"),S(empty,"knownValueAdjustment"));}}
    [Fact] public async Task IV24_Distinct(){await f.F1();var r=await f.Report("?groupBy=location");Assert.Equal(10,Items(r).Sum(i=>N(i!["totals"]!,"productCount")));Assert.Equal(6,N(r["summary"]!,"productCount"));}
    [Fact] public async Task IV25_ReceiptCountDisposal(){await f.Reset();await f.Product("A");var receipt=await f.Data.SendAsync("/api/goods-receipts",HttpMethod.Post,new{locationId=2,lines=new[]{new{unitId=f.Seed.Units["A"],qty=3,unitPrice=10}}},201);await f.Data.SendAsync($"/api/goods-receipts/{receipt!["id"]}/complete",HttpMethod.Post,new{confirmExpiryWarning=true});Value((await f.Report())["summary"]!,"30","30");var count=await f.Data.SendAsync("/api/stock-counts",HttpMethod.Post,new{scopeType="location",locationId=2},201);var id=N(count!,"id");await f.Data.SendAsync($"/api/stock-counts/{id}/lines",HttpMethod.Put,new{productId=f.Products["A"],locationId=2,countedQty=4});var submitted=await f.Data.SendAsync($"/api/stock-counts/{id}/submit",HttpMethod.Post,new{skipUncounted=true});var line=submitted!["lines"]!.AsArray().Single(i=>N(i!,"productId")==f.Products["A"])!;await f.Data.SendAsync($"/api/stock-counts/{id}/approve",HttpMethod.Post,new{lines=new[]{new{lineId=N(line,"id"),reason="other",adjustUnitCost=10}}});Value((await f.Report())["summary"]!,"40","40");await f.Data.SendAsync("/api/disposals",HttpMethod.Post,new{lines=new[]{new{productId=f.Products["A"],locationId=2,baseQty=1,reason="other"}}},201);Value((await f.Report())["summary"]!,"30","30");Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());}
    [Fact] public async Task IV26_SaleCancel(){await f.Reset();await f.Product("A");await f.Stock("A",3,2);var sale=await f.Data.SendAsync("/api/sales",HttpMethod.Post,new{id=Guid.CreateVersion7(),paymentMethod="cash",lines=new[]{new{unitId=f.Seed.Units["A"],qty=1}}},201);Value((await f.Report())["summary"]!,"4","4");await f.Data.SendAsync($"/api/sales/{sale!["id"]}/cancel",HttpMethod.Post,new{reason="IV26 fixture"});Value((await f.Report())["summary"]!,"6","6");}
    [Fact] public async Task IV27_Transfer(){await f.Reset();await f.Product("A");await f.Stock("A",3,2);await f.Data.SqlAsync($"""
        BEGIN TRANSACTION;
        DECLARE @t INT,@l INT,@lot INT=({f.LastLot("A")});
        INSERT inventory.transfers(from_location_id,to_location_id,created_by,note) VALUES(1,2,{f.Data.OwnerId},N'IV27 fixture'); SET @t=SCOPE_IDENTITY();
        INSERT inventory.transfer_lines(transfer_id,product_id,base_qty) VALUES(@t,{f.Products["A"]},1);SET @l=SCOPE_IDENTITY();
        INSERT inventory.stock_moves(product_id,lot_id,location_id,qty_change,unit_cost,doc_type,transfer_line_id,user_id) VALUES({f.Products["A"]},@lot,1,-1,2,'transfer_out',@l,{f.Data.OwnerId}),({f.Products["A"]},@lot,2,1,2,'transfer_in',@l,{f.Data.OwnerId});
        COMMIT;
        """);foreach(var mode in new[]{"product","category","location"}){var r=await f.Report("?groupBy="+mode);Value(r["summary"]!,"6","6");if(mode=="location")Assert.Equal(new[]{"4","2"},Items(r).Select(i=>S(i!["totals"]!,"value")));}Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());}
    [Fact] public async Task IV28_ReadOnly(){await f.F1();var before=await Audit();foreach(var mode in new[]{"product","location","category"})await f.Report("?groupBy="+mode);Assert.Equal(before,await Audit());}
    async Task<string> Audit(){await using var c=new SqlConnection(f.Data.ConnectionString);await c.OpenAsync();await using var q=new SqlCommand("SELECT (SELECT (SELECT * FROM inventory.lots ORDER BY id FOR JSON PATH) lots,(SELECT * FROM inventory.stock_moves ORDER BY id FOR JSON PATH) moves,(SELECT * FROM inventory.stock ORDER BY lot_id,location_id FOR JSON PATH) stock,(SELECT * FROM sales.sale_lines ORDER BY id FOR JSON PATH) lines FOR JSON PATH,WITHOUT_ARRAY_WRAPPER)",c);return (string)(await q.ExecuteScalarAsync())!;}
    [Fact] public async Task IV29_CommitBarrier(){await f.Reset();await f.Product("A");await f.Stock("A",1,.5m);await using var c=new SqlConnection(f.Data.ConnectionString);await c.OpenAsync();await using var tx=(SqlTransaction)await c.BeginTransactionAsync();await using var cmd=new SqlCommand("SET QUOTED_IDENTIFIER ON; "+f.StockSql("A",2,.5m,2),c,tx);await cmd.ExecuteNonQueryAsync();var before=await f.Report();Value(before["summary"]!,"1","1");Assert.Equal("1",S(Assert.Single(Items(before))!,"baseQty"));await tx.CommitAsync();var after=await f.Report();Value(after["summary"]!,"2","2");Assert.Equal("3",S(Assert.Single(Items(after))!,"baseQty"));Assert.Equal(2,N(after["summary"]!,"stockRowCount"));Assert.Equal("0",S(after,"knownValueAdjustment"));}
    [Theory][InlineData("2026-12-31T16:59:59.999Z","2026-12-31")][InlineData("2026-12-31T17:00:00Z","2027-01-01")]
    public async Task IV30_ClockPrecision(string now,string date){await f.Reset();f.Seed.Clock.Now=DateTimeOffset.Parse(now,System.Globalization.CultureInfo.InvariantCulture);await f.Product("A");await f.Stock("A",10000,.0001m);var reads=f.Seed.Clock.ReadCount;var r=await f.Report();Assert.Equal(reads+1,f.Seed.Clock.ReadCount);Value(r["summary"]!,"1","1");Assert.Equal(date,S(r,"date"));Assert.EndsWith("Z",S(r,"updatedAt"));Assert.Equal(f.Seed.Clock.Now,DateTimeOffset.Parse(S(r,"updatedAt"),System.Globalization.CultureInfo.InvariantCulture));}
    [Theory][InlineData(1,"2","1","-1")][InlineData(-1,"-2","-1","1")]
    public async Task IV13_14_AllGroupingModes(int qty,string total,string group,string adjustment)
    {
        await f.Reset();
        foreach(var k in new[]{"A","B","C"})
        {
            await f.Product(k);
            var tag="IV-"+Guid.NewGuid().ToString("N");
            await f.Data.SqlAsync($"INSERT catalog.locations(name,type) VALUES(N'{tag}','storage'); INSERT catalog.categories(name) VALUES(N'{tag}'); UPDATE catalog.products SET category_id=SCOPE_IDENTITY() WHERE id={f.Products[k]};");
            await using var c=new SqlConnection(f.Data.ConnectionString);await c.OpenAsync();await using var q=new SqlCommand($"SELECT id FROM catalog.locations WHERE name=N'{tag}'",c);
            var location=(int)(await q.ExecuteScalarAsync())!;
            await f.Stock(k,qty,.5m,location);
        }
        foreach(var mode in new[]{"product","location","category"})
        {
            var r=await f.Report("?groupBy="+mode);Value(r["summary"]!,total,total);
            Assert.Equal(3,Items(r).Count);Assert.All(Items(r),i=>Value(i!["totals"]!,group,group));Assert.Equal(adjustment,S(r,"knownValueAdjustment"));
        }
    }
}
