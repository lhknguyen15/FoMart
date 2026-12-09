using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
[System.Diagnostics.CodeAnalysis.SuppressMessage("Performance","CA1861:Avoid constant arrays as arguments",Justification="Expected là oracle cục bộ để review cùng assertion.")]
public sealed class LossTests(LossFixture f) : IClassFixture<LossFixture>
{
    static string S(JsonNode x,string k)=>x[k]!.GetValue<string>();
    static int N(JsonNode x,string k)=>x[k]!.GetValue<int>();
    static JsonArray Items(JsonNode r)=>r["items"]!.AsArray();
    static void Value(JsonNode t,string known,string? full){Assert.Equal(known,S(t,"knownLoss"));Assert.Equal(full,t["loss"]?.GetValue<string>());Assert.Equal(full is not null,t["isComplete"]!.GetValue<bool>());}
    static void Global(JsonNode r){var t=r["summary"]!;Value(t,"7702",null);Assert.Equal(9,N(t,"lineCount"));Assert.Equal(7,N(t,"documentCount"));Assert.Equal(5,N(t,"productCount"));Assert.Equal(3,N(t,"unknownLineCount"));Assert.Equal(2,N(t,"unknownCostLineCount"));Assert.Equal(1,N(t,"unattributedLineCount"));}
    const string Range="?from=2026-12-01&to=2026-12-09";
    async Task RequireSnapshots()=>Assert.Equal(1,await f.Scalar("SELECT COUNT(*) FROM sys.tables WHERE object_id=OBJECT_ID('inventory.count_loss_snapshots')"));
    [Fact] public Task LS01_Anonymous()=>f.Report(status:401,token:"");
    [Fact] public async Task LS02_Staff(){foreach(var flag in new[]{0,1}){await f.Data.SqlAsync($"UPDATE core.stores SET staff_can_see_cost={flag};");await f.Report(status:403,token:f.Data.StaffToken);}}
    [Fact] public async Task LS03_F1Reason(){await f.F1();var r=await f.Report();Global(r);Assert.Equal("-1",S(r,"knownLossAdjustment"));Assert.Equal(new[]{"disposal:expired","disposal:broken","disposal:damaged","disposal:other","count:loss","count:unknown","count:other"},Items(r).Select(i=>S(i!,"key")));Assert.Equal(new[]{"2001","1500","1000","0","1201","2000","1"},Items(r).Select(i=>S(i!["totals"]!,"knownLoss")));}
    [Fact] public async Task LS04_Product(){await f.F1();var r=await f.Report(Range+"&groupBy=product");Global(r);Assert.Equal(new[]{"5","4","4","1","3"},Items(r).Select(i=>S(i!,"baseQty")));Assert.Equal(new[]{"1","0","0","0","3"},Items(r).Select(i=>S(i!,"unknownBaseQty")));Assert.Equal(new[]{"4201","1501","0","2000","0"},Items(r).Select(i=>S(i!["totals"]!,"knownLoss")));Assert.Equal("0",S(r,"knownLossAdjustment"));}
    [Fact] public async Task LS05_LocationSource(){await f.F1();var r=await f.Report(Range+"&groupBy=location");Global(r);Assert.Equal(new[]{"5001","2701"},Items(r).Select(i=>S(i!["totals"]!,"knownLoss")));Assert.Equal(new[]{3,4},Items(r).Select(i=>N(i!["totals"]!,"productCount")));Assert.All(Items(r),i=>Assert.Null(i!["baseQty"]));Assert.Equal(new[]{"4501","3201"},r["sourceBreakdown"]!.AsArray().Select(i=>S(i!["totals"]!,"knownLoss")));}
    [Theory][InlineData("expired")][InlineData("broken")][InlineData("damaged")][InlineData("other")]
    public async Task LS06_DisposalReasons(string reason){await f.Reset();await f.Product("A");await f.Disposal("A",2,3,reason);Value((await f.Report())["summary"]!,"6","6");}
    [Theory][InlineData("loss")][InlineData("unknown")][InlineData("other")]
    public async Task LS07_CountReasons(string reason){await f.Reset();await f.Product("A");await f.Count("A",2,3,reason);Value((await f.Report())["summary"]!,"6","6");}
    [Fact] public async Task LS08_UnrecordedSale(){await f.Reset();await f.Product("A");await f.Count("A",2,3,"unrecorded_sale");Assert.Empty(Items(await f.Report()));}
    [Fact] public async Task LS09_ZeroAndPositive(){await f.Reset();await f.Product("A");await f.Stock("A",10,100);await f.Stock("A",-3,null);await f.ApiCount("A",7);Assert.Empty(Items(await f.Report()));}
    [Fact] public async Task LS10_Unapproved(){await f.Reset();await f.Product("A");await f.Stock("A",3);await f.Data.SendAsync("/api/disposals",HttpMethod.Post,new{lines=new[]{new{productId=f.Products["A"],locationId=1,baseQty=1,reason="other"}}},201,f.Data.StaffToken);Assert.Empty(Items(await f.Report()));}
    [Fact] public async Task LS11_PrimarySnapshot(){await f.Reset();await f.Product("A");await f.Stock("A",10,100);await f.Stock("A",-3,null);var line=await f.ApiCount("A",6);var r=await f.Report();Value(r["summary"]!,"100","100");Assert.Equal(1,N(r["summary"]!,"lineCount"));Assert.Equal(1,await f.Scalar($"SELECT COUNT(*) FROM inventory.count_loss_snapshots WHERE count_line_id={line} AND base_qty=1 AND known_base_qty=1 AND unknown_base_qty=0 AND known_cost=100"));Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());}
    [Fact] public async Task LS12_LegacyMixed(){await f.Reset();await f.Product("A");await f.Count("A",1,parts:[(-1,100m),(-3,100m),(3,null)]);var r=await f.Report();Value(r["summary"]!,"0",null);Assert.Equal(1,N(r["summary"]!,"unattributedLineCount"));Assert.Equal(0,N(r["summary"]!,"unknownCostLineCount"));}
    [Theory][InlineData(false,"201",null)][InlineData(true,"0","0")]
    public async Task LS13_LegacyClean(bool zero,string known,string? full){await f.Reset();await f.Product("A");await f.Count("A",3,parts:zero?[(-3,0m)]:[(-2,100.25m),(-1,null)]);var r=await f.Report(Range+"&groupBy=product");Value(r["summary"]!,known,full);Assert.Equal(zero?"0":"1",S(Items(r)[0]!,"unknownBaseQty"));}
    [Fact] public async Task LS14_MissingAndMismatch(){await f.Reset();await f.Product("A");await f.Disposal("A",2,3,moves:false);await f.Count("A",2,parts:[(-1,3m)]);Value((await f.Report())["summary"]!,"0",null);Assert.Equal(2,N((await f.Report())["summary"]!,"unattributedLineCount"));}
    [Fact] public async Task LS15_Distinct(){await f.F1();var r=await f.Report();Assert.Equal(9,Items(r).Sum(i=>N(i!["totals"]!,"documentCount")));Assert.Equal(7,N(r["summary"]!,"documentCount"));}
    [Fact] public async Task LS16_ApprovalDate(){await f.Reset();await f.Product("A");var id=await f.Disposal("A",1,7,at:"2026-12-01T01:00:00");await f.Data.SqlAsync($"UPDATE inventory.disposals SET created_at='2020-01-01' WHERE id={id};");Value((await f.Report())["summary"]!,"7","7");await f.Data.SqlAsync($"UPDATE inventory.disposals SET decided_at='2026-11-30T16:59:59.999' WHERE id={id};");Assert.Empty(Items(await f.Report()));}
    [Theory][InlineData("2026-11-30T16:59:59.999",0)][InlineData("2026-11-30T17:00:00",1)][InlineData("2026-12-09T05:00:00",1)][InlineData("2026-12-09T05:00:00.001",0)]
    public async Task LS17_ClockBoundary(string at,int count){await f.Reset();await f.Product("A");await f.Disposal("A",1,1,at:at);var reads=f.Seed.Seed.Clock.ReadCount;var r=await f.Report();Assert.Equal(reads+1,f.Seed.Seed.Clock.ReadCount);Assert.Equal(count,N(r["summary"]!,"lineCount"));Assert.EndsWith("Z",S(r,"updatedAt"));}
    [Theory][InlineData("")][InlineData("?from=bad&to=2026-12-09")][InlineData("?from=2026-12-09&to=2026-12-01")][InlineData("?from=2026-12-01&to=2026-12-10")][InlineData("?from=2025-12-08&to=2026-12-09")][InlineData(Range+"&groupBy=")][InlineData(Range+"&groupBy=bad")][InlineData(Range+"&page=0")][InlineData(Range+"&page=2147483648")][InlineData(Range+"&pageSize=26")]
    public Task LS18_Invalid(string query)=>f.Report(query,status:400);
    [Fact] public async Task LS19_RoundScope(){await f.Reset();foreach(var k in new[]{"A","B","C"}){await f.Product(k);await f.Disposal(k,1,.5m);}var r=await f.Report(Range+"&groupBy=product");Value(r["summary"]!,"2","2");Assert.All(Items(r),i=>Value(i!["totals"]!,"1","1"));Assert.Equal("-1",S(r,"knownLossAdjustment"));Assert.Equal("-1",S(await f.Report(Range+"&groupBy=product&page=3"),"knownLossAdjustment"));Assert.Equal("0",S(await f.Report(),"knownLossAdjustment"));}
    [Fact] public async Task LS20_Large(){await f.Reset();await f.Product("A");await f.Count("A",2000000000,9999999999.9999m,snapshotKnown:19999999999999800000m);var r=await f.Report(Range+"&groupBy=product");Value(r["summary"]!,"19999999999999800000","19999999999999800000");Assert.Equal("2000000000",S(Items(r)[0]!,"baseQty"));}
    [Fact] public async Task LS21_Paging(){await f.Reset();int? doc=null;for(int i=0;i<26;i++){var k="K"+i;await f.Product(k);doc=await f.Disposal(k,1,1,doc:doc);}foreach(var (query,count) in new[]{("&page=1",25),("&page=2",1),("&page=3",0),("&pageSize=50",26)}){var r=await f.Report(Range+"&groupBy=product"+query);Assert.Equal(count,Items(r).Count);Value(r["summary"]!,"26","26");Assert.Equal(1,N(r["summary"]!,"documentCount"));}}
    [Fact] public async Task LS22_EmptyUnknown(){await f.Reset();var r=await f.Report();Value(r["summary"]!,"0","0");Assert.Empty(Items(r));Assert.Equal(0,N(r,"totalPages"));Assert.Equal(2,r["sourceBreakdown"]!.AsArray().Count);await f.Product("A");await f.Disposal("A",1,null);Value((await f.Report())["summary"]!,"0",null);}
    [Fact] public async Task LS23_Metadata(){await f.Reset();await f.Product("A");await f.Disposal("A",2,1.25m);await f.Data.SqlAsync($"UPDATE inventory.lots SET unit_cost=99 WHERE product_id={f.Products["A"]};UPDATE catalog.products SET name=N'Tên mới',status='inactive' WHERE id={f.Products["A"]};UPDATE catalog.product_units SET name=N'lon',sale_price=999 WHERE product_id={f.Products["A"]};");var r=await f.Report(Range+"&groupBy=product");Value(r["summary"]!,"3","3");Assert.Equal("Tên mới",S(Items(r)[0]!,"name"));Assert.Equal("lon",S(Items(r)[0]!,"baseUnitName"));}
    [Fact] public async Task LS24_OwnerDisposal(){await f.Reset();await f.Product("A");await f.Stock("A",3,10);await f.Data.SendAsync("/api/disposals",HttpMethod.Post,new{lines=new[]{new{productId=f.Products["A"],locationId=1,baseQty=2,reason="expired"}}},201);await f.PinDisposalApproval("A");Value((await f.Report())["summary"]!,"20","20");}
    [Fact] public async Task LS25_StaffApproveReject(){await f.Reset();await f.Product("A");await f.Stock("A",3,10);var doc=await f.Data.SendAsync("/api/disposals",HttpMethod.Post,new{lines=new[]{new{productId=f.Products["A"],locationId=1,baseQty=1,reason="other"}}},201,f.Data.StaffToken);Assert.Empty(Items(await f.Report()));await f.Data.SendAsync($"/api/disposals/{doc!["id"]}/approve",HttpMethod.Post,new{});await f.PinDisposalApproval("A");Value((await f.Report())["summary"]!,"10","10");var rejected=await f.Data.SendAsync("/api/disposals",HttpMethod.Post,new{lines=new[]{new{productId=f.Products["A"],locationId=1,baseQty=1,reason="other"}}},201,f.Data.StaffToken);await f.Data.SendAsync($"/api/disposals/{rejected!["id"]}/reject",HttpMethod.Post,new{reason="Fixture reject"});Value((await f.Report())["summary"]!,"10","10");}
    [Fact] public async Task LS26_CountApi(){await RequireSnapshots();await f.Reset();await f.Product("A");await f.Stock("A",3,10);var line=await f.ApiCount("A",1);Assert.Equal(1,await f.Scalar($"SELECT COUNT(*) FROM inventory.count_loss_snapshots WHERE count_line_id={line} AND known_cost=20 AND base_qty=2"));Value((await f.Report())["summary"]!,"20","20");}
    [Fact] public async Task LS27_ExcludedReasonSnapshot(){await RequireSnapshots();await f.Reset();await f.Product("A");await f.Stock("A",3,10);var line=await f.ApiCount("A",2,"unrecorded_sale");Assert.Equal(1,await f.Scalar($"SELECT COUNT(*) FROM inventory.count_loss_snapshots WHERE count_line_id={line}"));Assert.Empty(Items(await f.Report()));}
    [Fact] public async Task LS28_SchemaAndDuplicate(){Assert.Equal(1,await f.Scalar("SELECT COUNT(*) FROM sys.tables WHERE object_id=OBJECT_ID('inventory.count_loss_snapshots')"));await f.Reset();await f.Product("A");await f.Stock("A",3,10);var line=await f.ApiCount("A",2);var count=await f.Scalar($"SELECT count_id FROM inventory.count_lines WHERE id={line}");await f.Data.SendAsync($"/api/stock-counts/{count}/approve",HttpMethod.Post,new{lines=new[]{new{lineId=line,reason="loss"}}},409);Assert.Equal(1,await f.Scalar($"SELECT COUNT(*) FROM inventory.count_loss_snapshots WHERE count_line_id={line}"));Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());}
    [Fact] public async Task LS29_ReadOnly(){await f.F1();var before=await f.Audit();foreach(var mode in new[]{"reason","product","location"})await f.Report(Range+"&groupBy="+mode);Assert.Equal(before,await f.Audit());}
    [Fact] public async Task LS30_CommitBarrier(){await f.Reset();await f.Product("A");var id=await f.Disposal("A",1,7,at:"2020-01-01");await using var c=new SqlConnection(f.Data.ConnectionString);await c.OpenAsync();await using var tx=(SqlTransaction)await c.BeginTransactionAsync();await using var command=new SqlCommand($"SET QUOTED_IDENTIFIER ON;UPDATE inventory.disposals SET decided_at='2026-12-09T01:00:00' WHERE id={id}",c,tx);await command.ExecuteNonQueryAsync();Value((await f.Report())["summary"]!,"0","0");await tx.CommitAsync();var r=await f.Report();Value(r["summary"]!,"7","7");Assert.Equal(1,N(r["summary"]!,"lineCount"));}
    [Fact] public async Task LS14_InvalidSnapshotDoesNotFallback()
    {
        await f.Reset();await f.Product("A");var line=await f.Count("A",1,100,snapshotKnown:100);
        await f.Data.SqlAsync($"UPDATE inventory.count_loss_snapshots SET base_qty=2,known_base_qty=2 WHERE count_line_id={line};");
        var r=await f.Report();Value(r["summary"]!,"0",null);Assert.Equal(1,N(r["summary"]!,"unattributedLineCount"));
    }
    [Fact] public async Task LS28_RollbackAndRetry()
    {
        await f.Reset();await f.Product("A");await f.Product("B");await f.Stock("A",3,10);
        var count=await f.Data.SendAsync("/api/stock-counts",HttpMethod.Post,new{scopeType="location",locationId=1},201);var id=N(count!,"id");
        await f.Data.SendAsync($"/api/stock-counts/{id}/lines",HttpMethod.Put,new{productId=f.Products["A"],locationId=1,countedQty=2});
        await f.Data.SendAsync($"/api/stock-counts/{id}/lines",HttpMethod.Put,new{productId=f.Products["B"],locationId=1,countedQty=1});
        var submitted=await f.Data.SendAsync($"/api/stock-counts/{id}/submit",HttpMethod.Post,new{skipUncounted=true});
        var a=submitted!["lines"]!.AsArray().Single(l=>N(l!,"productId")==f.Products["A"])!;
        var b=submitted["lines"]!.AsArray().Single(l=>N(l!,"productId")==f.Products["B"])!;
        var before=await f.Audit();
        await f.Data.SendAsync($"/api/stock-counts/{id}/approve",HttpMethod.Post,new{lines=new[]{new{lineId=N(a,"id"),reason="loss"},new{lineId=N(b,"id"),reason="unrecorded_receipt"}}},409);
        Assert.Equal(before,await f.Audit());Assert.Equal(0,await f.Scalar($"SELECT COUNT(*) FROM inventory.count_loss_snapshots WHERE count_line_id={N(a,"id")}"));
        await f.Data.SendAsync($"/api/stock-counts/{id}/approve",HttpMethod.Post,new{lines=new[]{new{lineId=N(a,"id"),reason="loss",adjustUnitCost=1},new{lineId=N(b,"id"),reason="unrecorded_receipt",adjustUnitCost=1}}});
        Assert.Equal(1,await f.Scalar($"SELECT COUNT(*) FROM inventory.count_loss_snapshots WHERE count_line_id={N(a,"id")} AND known_cost=10"));
        Assert.Equal(0,await f.Scalar($"SELECT COUNT(*) FROM inventory.count_loss_snapshots WHERE count_line_id={N(b,"id")}"));
        Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }
    [Fact] public async Task LS28_SnapshotConstraintsAndPermissions()
    {
        await f.Reset();await f.Product("A");var line=await f.Count("A",1,100);
        var bad=await Assert.ThrowsAsync<SqlException>(()=>f.Data.SqlAsync($"INSERT inventory.count_loss_snapshots(count_line_id,base_qty,known_base_qty,unknown_base_qty,known_cost) VALUES({line},1,0,0,0);"));Assert.Equal(547,bad.Number);
        await f.Data.SqlAsync($"INSERT inventory.count_loss_snapshots(count_line_id,base_qty,known_base_qty,unknown_base_qty,known_cost) VALUES({line},1,1,0,100); IF DATABASE_PRINCIPAL_ID('loss_test_app') IS NULL BEGIN CREATE USER loss_test_app WITHOUT LOGIN; ALTER ROLE fomart_app ADD MEMBER loss_test_app; END;");
        foreach(var sql in new[]{$"UPDATE inventory.count_loss_snapshots SET known_cost=101 WHERE count_line_id={line}",$"DELETE inventory.count_loss_snapshots WHERE count_line_id={line}"})
        {
            var denied=await Assert.ThrowsAsync<SqlException>(()=>f.Data.SqlAsync($"EXECUTE AS USER='loss_test_app';BEGIN TRY {sql};REVERT;END TRY BEGIN CATCH REVERT;THROW;END CATCH;"));Assert.Equal(229,denied.Number);
        }
    }
    [Fact] public async Task LS26_PrimaryMixedKnownZeroAndUnknown()
    {
        await f.Reset();await f.Product("A");await f.Stock("A",2,0);await f.Stock("A",1,100);await f.Stock("A",3,null);
        var line=await f.ApiCount("A",1);
        Assert.Equal(1,await f.Scalar($"SELECT COUNT(*) FROM inventory.count_loss_snapshots WHERE count_line_id={line} AND base_qty=5 AND known_base_qty=3 AND unknown_base_qty=2 AND known_cost=100"));
        var r=await f.Report(Range+"&groupBy=product");Value(r["summary"]!,"100",null);
        Assert.Equal(1,N(r["summary"]!,"unknownCostLineCount"));Assert.Equal(0,N(r["summary"]!,"unattributedLineCount"));Assert.Equal("2",S(Items(r)[0]!,"unknownBaseQty"));
        Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }
    [Fact] public async Task LS14_LegacyLocationMismatch()
    {
        await f.Reset();await f.Product("A");var line=await f.Count("A",1,100);
        await f.Data.SqlAsync($"UPDATE inventory.count_lines SET location_id=2 WHERE id={line};");
        var r=await f.Report();Value(r["summary"]!,"0",null);Assert.Equal(1,N(r["summary"]!,"unattributedLineCount"));
    }
    [Fact] public async Task LS30_CountApprovalAtomicSnapshotAndNormalization()
    {
        await f.Reset();await f.Product("A");await f.Stock("A",10,100);await f.Stock("A",-3,null);
        // Approval thật dùng giờ hệ thống: khoảng chỉ của barrier đi theo ngày chạy CI, kể cả qua nửa đêm VN.
        f.Seed.Seed.Clock.Now=DateTimeOffset.UtcNow.AddMinutes(5);
        var approvalDay=DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(f.Seed.Seed.Clock.Now.UtcDateTime,TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh")));
        var approvalRange=$"?from={approvalDay.AddDays(-1):yyyy-MM-dd}&to={approvalDay:yyyy-MM-dd}";
        var count=await f.Data.SendAsync("/api/stock-counts",HttpMethod.Post,new{scopeType="location",locationId=1},201);var id=N(count!,"id");
        await f.Data.SendAsync($"/api/stock-counts/{id}/lines",HttpMethod.Put,new{productId=f.Products["A"],locationId=1,countedQty=6});
        var submitted=await f.Data.SendAsync($"/api/stock-counts/{id}/submit",HttpMethod.Post,new{skipUncounted=true});
        var line=N(submitted!["lines"]!.AsArray().Single(l=>N(l!,"productId")==f.Products["A"])!,"id");
        await using var gate=new SqlConnection(f.Data.ConnectionString);await gate.OpenAsync();
        await using(var acquire=new SqlCommand("EXEC sys.sp_getapplock @Resource='loss_primary_gate',@LockMode='Exclusive',@LockOwner='Session',@LockTimeout=0;",gate))await acquire.ExecuteNonQueryAsync();
        // Chặn approval thật ngay sau INSERT snapshot, khi primary moves chưa commit và normalize chưa chạy.
        await f.Data.SqlAsync("CREATE TRIGGER inventory.TR_loss_test_gate ON inventory.count_loss_snapshots AFTER INSERT AS BEGIN DECLARE @result INT; EXEC @result=sys.sp_getapplock @Resource='loss_primary_gate',@LockMode='Shared',@LockOwner='Transaction',@LockTimeout=15000; IF @result<0 THROW 51000,'Loss test gate timeout',1; END;");
        Task<JsonNode?>? approval=null;
        try
        {
            approval=f.Data.SendAsync($"/api/stock-counts/{id}/approve",HttpMethod.Post,new{lines=new[]{new{lineId=line,reason="loss"}}});
            var waiting=false;
            for(var attempt=0;attempt<100;attempt++)
            {
                if(await f.Scalar("SELECT COUNT(*) FROM sys.dm_tran_locks WHERE resource_database_id=DB_ID() AND resource_type='APPLICATION' AND request_status='WAIT' AND resource_description LIKE '%loss_primary_gate%'")>0){waiting=true;break;}
                await Task.Delay(50);
            }
            Assert.True(waiting,"Approval chưa tới barrier snapshot; không coi timeout là pass.");
            foreach(var view in new[]{"reason","product","location"})
            {
                var before=await f.Report(approvalRange+"&groupBy="+view);Value(before["summary"]!,"0","0");Assert.Empty(Items(before));
                Assert.Equal("0",S(before,"knownLossAdjustment"));Assert.All(before["sourceBreakdown"]!.AsArray(),s=>Value(s!["totals"]!,"0","0"));
            }
            Assert.Equal(0,await f.Scalar($"SELECT COUNT(*) FROM inventory.count_loss_snapshots WHERE count_line_id={line}"));
        }
        finally
        {
            await using(var release=new SqlCommand("EXEC sys.sp_releaseapplock @Resource='loss_primary_gate',@LockOwner='Session';",gate))await release.ExecuteNonQueryAsync();
            try { if(approval is not null)await approval; }
            finally { await f.Data.SqlAsync("DROP TRIGGER inventory.TR_loss_test_gate;"); }
        }
        foreach(var view in new[]{"reason","product","location"})
        {
            var after=await f.Report(approvalRange+"&groupBy="+view);Value(after["summary"]!,"100","100");Assert.Equal(1,N(after["summary"]!,"lineCount"));Assert.Single(Items(after));
            Value(Items(after)[0]!["totals"]!,"100","100");Assert.Equal("0",S(after,"knownLossAdjustment"));
            Value(after["sourceBreakdown"]![0]!["totals"]!,"0","0");Value(after["sourceBreakdown"]![1]!["totals"]!,"100","100");
        }
        Assert.Equal(1,await f.Scalar($"SELECT COUNT(*) FROM inventory.count_loss_snapshots WHERE count_line_id={line} AND base_qty=1 AND known_cost=100"));
        Assert.Equal(3,await f.Scalar($"SELECT COUNT(*) FROM inventory.stock_moves WHERE count_line_id={line}"));
        Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }
    [Theory][InlineData("pending")][InlineData("rejected")]
    public async Task LS10_DisposalStatesExcluded(string status)
    {
        await f.Reset();await f.Product("A");var doc=await f.Disposal("A",1,100);
        await f.Data.SqlAsync($"UPDATE inventory.disposals SET status='{status}',decided_by={(status=="pending"?"NULL":f.Data.OwnerId.ToString(System.Globalization.CultureInfo.InvariantCulture))},decided_at={(status=="pending"?"NULL":"'2026-12-09T01:00:00'")} WHERE id={doc};");Assert.Empty(Items(await f.Report()));
    }
    [Theory][InlineData("counting")][InlineData("submitted")][InlineData("cancelled")]
    public async Task LS10_CountStatesExcluded(string status)
    {
        await f.Reset();await f.Product("A");var line=await f.Count("A",1,100);
        await f.Data.SqlAsync($"UPDATE inventory.stock_counts SET status='{status}',approved_by=NULL,approved_at=NULL WHERE id=(SELECT count_id FROM inventory.count_lines WHERE id={line});");
        try { Assert.Empty(Items(await f.Report())); }
        finally { await f.Data.SqlAsync($"UPDATE inventory.stock_counts SET status='approved',approved_by={f.Data.OwnerId},approved_at='2020-01-01' WHERE id=(SELECT count_id FROM inventory.count_lines WHERE id={line});"); }
    }
    [Fact] public async Task LS17_YearLeapAndInclusiveEnd()
    {
        await f.Reset();await f.Product("A");await f.Disposal("A",1,100,at:"2025-12-31T17:00:00");
        Value((await f.Report("?from=2026-01-01&to=2026-01-01"))["summary"]!,"100","100");
        Assert.Empty(Items(await f.Report("?from=2025-12-31&to=2025-12-31")));
        await f.Report("?from=2024-02-29&to=2025-02-28");
        await f.Report("?from=2024-02-29&to=2025-03-01",status:400);
        await f.Report("?from=2025-02-29&to=2025-03-01",status:400);
    }
}
