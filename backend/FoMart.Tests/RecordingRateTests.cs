using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
[System.Diagnostics.CodeAnalysis.SuppressMessage("Performance","CA1861:Avoid constant arrays as arguments",Justification="Expected độc lập của plan đã duyệt.")]
public sealed class RecordingRateTests(RecordingRateFixture f) : IClassFixture<RecordingRateFixture>
{
    static JsonNode T(JsonNode r)=>r["summary"]!;
    static string S(JsonNode r,string key)=>r[key]!.GetValue<string>();
    static int N(JsonNode r,string key)=>r[key]!.GetValue<int>();
    static int? Rate(JsonNode r)=>r["recordingRateBasisPoints"]?.GetValue<int>();
    static void Totals(JsonNode t,string recorded,string known,string? full,string? denominator,int? rate,string status="available")
    {
        Assert.Equal(recorded,S(t,"recordedRevenue"));Assert.Equal(known,S(t,"knownUnrecordedRevenue"));
        Assert.Equal(full,t["unrecordedRevenue"]?.GetValue<string>());Assert.Equal(denominator,t["estimatedTotalRevenue"]?.GetValue<string>());
        Assert.Equal(rate,Rate(t));Assert.Equal(status,S(t,"rateStatus"));Assert.Equal(full is not null,t["isComplete"]!.GetValue<bool>());
    }
    [Fact] public Task RR01_Anonymous()=>f.Report(status:401,token:"");
    [Fact] public async Task RR02_Roles(){foreach(var flag in new[]{0,1}){await f.Data.SqlAsync($"UPDATE core.stores SET staff_can_see_cost={flag};");await f.Report(status:403,token:f.Data.StaffToken);}await f.Report();}
    [Fact] public async Task RR03_F1(){await f.F1();var t=T(await f.Report());Totals(t,"46000","15000",null,null,null,"missing_price");Assert.Equal(5,N(t,"paidCount"));Assert.Equal(6,N(t,"unrecordedLineCount"));Assert.Equal(5,N(t,"countDocumentCount"));Assert.Equal(4,N(t,"unrecordedProductCount"));Assert.Equal(1,N(t,"unpricedLineCount"));Assert.Equal(1,N(t,"unpricedProductCount"));}
    [Fact] public async Task RR04_DenseDays(){await f.F1();var d=(await f.Report())["days"]!.AsArray();Assert.Equal(6,d.Count);Assert.Equal(new int?[]{8108,8824,null,null,0,null},d.Select(x=>Rate(x!["totals"]!)));Assert.Equal("2026-12-06",S(d[5]!,"date"));Assert.Equal(0,N(d[5]!["totals"]!,"paidCount"));}
    [Fact] public async Task RR05_Complete(){await f.F1(true);var r=await f.Report();Totals(T(r),"46000","20000","20000","66000",6970);Assert.Equal(1667,Rate(r["days"]![2]!["totals"]!));}
    [Fact] public async Task RR06_PaidOnly(){await f.Reset();await f.Sale(5);await f.Sale(7,method:"transfer");await f.Sale(999,status:"pending_payment",method:"transfer");await f.Sale(999,status:"cancelled");Totals(T(await f.Report()),"12","0","0","12",10000);}
    [Fact] public async Task RR07_UndeclaredMultiLine(){await f.Reset();await f.Product("A",9999);var id=await f.Sale(20,key:"A");await f.Sale(30,id:id);var t=T(await f.Report());Totals(t,"50","0","0","50",10000);Assert.Equal(1,N(t,"paidCount"));}
    [Theory][InlineData("loss",1)][InlineData("unknown",1)][InlineData("other",1)][InlineData("other",0)][InlineData("undelivered_sale",-1)][InlineData("unrecorded_receipt",-1)]
    public async Task RR08_Excluded(string reason,int qty){await f.Reset();await f.Product("A");await f.Count("A",qty,reason:reason);Assert.Equal(0,N(T(await f.Report()),"unrecordedLineCount"));}
    [Theory][InlineData("counting")][InlineData("submitted")][InlineData("cancelled")]
    public async Task RR09_Status(string status){await f.Reset();await f.Product("A");var line=await f.Count("A");await f.Data.SqlAsync($"UPDATE inventory.stock_counts SET status='{status}',approved_by=NULL,approved_at=NULL WHERE id=(SELECT count_id FROM inventory.count_lines WHERE id={line});");Assert.Equal(0,N(T(await f.Report()),"unrecordedLineCount"));}
    [Fact] public async Task RR10_NormalizeLegacy(){await f.Reset();await f.Product("A");await f.Seed.Count("A",1,reason:"unrecorded_sale",parts:[(-1,100m),(-3,100m),(3,null)],at:"2026-12-01T01:00:00");Totals(T(await f.Report()),"0","100","100","100",0);}
    [Fact] public async Task RR11_BasePrice(){await f.Reset();await f.Product("A",7);await f.Data.SqlAsync($"INSERT catalog.product_units(product_id,name,factor,sale_price,is_base,is_default_purchase) VALUES({f.Products["A"]},N'thùng',24,1,0,0);");await f.Count("A",2);Assert.Equal("14",S(T(await f.Report()),"unrecordedRevenue"));}
    [Fact] public async Task RR12_Reprice(){await f.F1(true);await f.Data.SqlAsync($"UPDATE catalog.product_units SET sale_price=2500 WHERE product_id={f.Products["A"]} AND is_base=1;");Totals(T(await f.Report()),"46000","21500","21500","67500",6815);}
    [Fact] public async Task RR13_MissingVersusZero(){await f.F1();var d=(await f.Report())["days"]!;Totals(d[2]!["totals"]!,"1000","0",null,null,null,"missing_price");Totals(d[3]!["totals"]!,"0","0","0","0",null,"no_revenue");}
    [Fact] public async Task RR14_EmptyAndZeroActivity(){await f.Reset();var t=T(await f.Report());Totals(t,"0","0","0","0",null,"no_revenue");Assert.Equal(0,N(t,"paidCount"));await f.Sale(0);t=T(await f.Report());Assert.Null(Rate(t));Assert.Equal(1,N(t,"paidCount"));}
    [Fact] public async Task RR15_OnlyU(){await f.Reset();await f.Product("A");await f.Count("A");Totals(T(await f.Report()),"0","100","100","100",0);}
    [Fact] public async Task RR16_Weighted(){await f.Reset();await f.Sale(1);await f.Product("A",3);await f.Count("A",at:"2026-12-02T01:00:00");Assert.Equal(2500,Rate(T(await f.Report())));}
    [Theory][InlineData(1,31,313)][InlineData(19999,1,10000)][InlineData(1,2,3333)]
    public async Task RR17_HalfUp(long recorded,long retail,int expected){await f.Reset();await f.Sale(recorded);await f.Product("A",retail);await f.Count("A");Assert.Equal(expected,Rate(T(await f.Report())));}
    [Fact] public async Task RR18_Int64(){await f.Reset();await f.Sale(9000000000000000000);await f.Sale(9000000000000000000);await f.Product("A",9999999999);await f.Count("A",2000000000);Totals(T(await f.Report()),"18000000000000000000","19999999998000000000","19999999998000000000","37999999998000000000",4737);}
    [Fact] public async Task RR19_DecimalOverflow(){await f.Reset();await f.Sale(1);foreach(var key in new[]{"A","B","C","D","E"}){await f.Product(key,9000000000000000000);await f.Count(key,2000000000);}Totals(T(await f.Report()),"1","90000000000000000000000000000","90000000000000000000000000000","90000000000000000000000000001",0);}
    [Fact] public async Task RR20_Distinct(){await f.F1();var r=await f.Report();Assert.Equal(4,N(T(r),"unrecordedProductCount"));Assert.Equal(6,r["days"]!.AsArray().Sum(d=>N(d!["totals"]!,"unrecordedProductCount")));Assert.Equal(1,N(r["days"]![0]!["totals"]!,"countDocumentCount"));}
    [Fact] public async Task RR21_EventDate(){await f.Reset();await f.Product("A");var line=await f.Count("A");await f.Data.SqlAsync($"UPDATE inventory.stock_counts SET created_at='2020-01-01',submitted_at='2020-01-01' WHERE id=(SELECT count_id FROM inventory.count_lines WHERE id={line});");Assert.Equal("100",S(T(await f.Report()),"unrecordedRevenue"));}
    [Fact] public async Task RR22_Calendar(){await f.Reset();await f.Sale(1,"2025-12-31T17:00:00");Assert.Equal("1",S(T(await f.Report("?from=2026-01-01&to=2026-01-01")),"recordedRevenue"));await f.Report("?from=2024-02-29&to=2025-02-28");await f.Report("?from=2024-02-29&to=2025-03-01",400);}
    [Theory][InlineData("2026-11-30T16:59:59.999",0)][InlineData("2026-11-30T17:00:00",1)][InlineData("2026-12-09T05:00:00",1)][InlineData("2026-12-09T05:00:00.001",0)]
    public async Task RR23_Cutoff(string at,int count){await f.Reset();await f.Product("A");await f.Count("A",at:at);await f.Sale(1,at);var reads=f.Clock.ReadCount;var r=await f.Report("?from=2026-12-01&to=2026-12-09");Assert.Equal(reads+1,f.Clock.ReadCount);Assert.Equal(count,N(T(r),"paidCount"));Assert.Equal(count,N(T(r),"unrecordedLineCount"));Assert.EndsWith("Z",S(r,"updatedAt"));}
    [Theory][InlineData("")][InlineData("?from=bad&to=2026-12-06")][InlineData("?from=2026-12-07&to=2026-12-06")][InlineData("?from=2026-12-01&to=2026-12-10")][InlineData("?from=2025-12-08&to=2026-12-09")]
    public Task RR24_Invalid(string query)=>f.Report(query,400);
    [Fact] public async Task RR25_Cancel(){await f.F1(true);await f.Data.SqlAsync($"UPDATE sales.sales SET status='cancelled',cancelled_at='2026-12-08',cancelled_by={f.Data.OwnerId},cancel_reason=N'Test' WHERE id='{f.FirstSale}';");Totals(T(await f.Report()),"26000","20000","20000","46000",5652);Assert.Equal("0",S(T(await f.Report("?from=2026-12-08&to=2026-12-08")),"recordedRevenue"));}
    [Fact] public async Task RR26_RealCount(){await f.Reset();await f.Product("A");await f.Seed.Stock("A",10,100);await f.Seed.Stock("A",-3,null);await f.Seed.ApiCount("A",6,"unrecorded_sale");Totals(T(await f.Report("?from=2026-12-01&to=2026-12-09")),"0","100","100","100",0);Assert.Empty((await f.Data.SendAsync("/api/stock/ledger-check"))!.AsArray());}
    [Fact] public async Task RR27_RealSales(){await f.Reset();await f.Product("A");var id=Guid.CreateVersion7();await f.Data.SendAsync("/api/sales",HttpMethod.Post,new{id,paymentMethod="transfer",locationId=1,lines=new[]{new{productId=f.Products["A"],unitId=f.Seed.Seed.Seed.Units["A"],qty=1}}},201);Assert.Equal("0",S(T(await f.Report("?from=2026-12-01&to=2026-12-09")),"recordedRevenue"));await f.Data.SendAsync($"/api/sales/{id}/confirm-payment",HttpMethod.Post,new{});await f.Data.SendAsync($"/api/sales/{id}/confirm-payment",HttpMethod.Post,new{},409);await f.Data.SqlAsync($"UPDATE sales.sales SET paid_at='2026-12-01T01:00:00' WHERE id='{id}';");var r=await f.Report("?from=2026-12-01&to=2026-12-09");Assert.Equal("100",S(T(r),"recordedRevenue"));var revenue=await f.Data.SendAsync("/api/reports/revenue?from=2026-12-01&to=2026-12-09");Assert.Equal(100,revenue!["summary"]!["revenue"]!.GetValue<int>());}
    [Fact] public async Task RR28_ReadOnly(){await f.F1();var before=await f.Seed.Audit();await f.Report();Assert.Equal(before,await f.Seed.Audit());}
    [Theory][InlineData("2026-11-01","2026-12-02",32)][InlineData("2024-02-29","2025-02-28",366)]
    public async Task RR29_DenseBounded(string from,string to,int count){await f.Reset();var d=(await f.Report($"?from={from}&to={to}"))["days"]!.AsArray();Assert.Equal(count,d.Count);Assert.Equal(from,S(d[0]!,"date"));Assert.Equal(to,S(d[^1]!,"date"));}
    [Fact] public async Task RR30_TransactionSnapshot()
    {
        await f.F1(true);await using var c=new SqlConnection(f.Data.ConnectionString);await c.OpenAsync();await using var tx=(SqlTransaction)await c.BeginTransactionAsync();
        await using var q=new SqlCommand($"SET QUOTED_IDENTIFIER ON;UPDATE catalog.product_units SET sale_price=2500 WHERE product_id={f.Products["A"]} AND is_base=1;UPDATE sales.sales SET status='cancelled',cancelled_by={f.Data.OwnerId},cancelled_at='2026-12-08',cancel_reason=N'barrier' WHERE id='{f.FirstSale}';",c,tx);await q.ExecuteNonQueryAsync();
        Totals(T(await f.Report()),"46000","20000","20000","66000",6970);
        var readers=Enumerable.Range(0,8).Select(_=>f.Report()).ToArray();await tx.CommitAsync();
        var concurrent=await Task.WhenAll(readers);
        foreach(var r in concurrent.Append(await f.Report()))
        {
            var old=S(T(r),"recordedRevenue")=="46000";
            Totals(T(r),old?"46000":"26000",old?"20000":"21500",old?"20000":"21500",old?"66000":"47500",old?6970:5474);
            var day=r["days"]![0]!["totals"]!;Totals(day,old?"30000":"10000",old?"7000":"8000",old?"7000":"8000",old?"37000":"18000",old?8108:5556);
            Assert.Equal(old?5:4,N(T(r),"paidCount"));Assert.Equal(6,N(T(r),"unrecordedLineCount"));Assert.Equal(5,N(T(r),"countDocumentCount"));
            Assert.Equal(S(T(r),"recordedRevenue"),r["days"]!.AsArray().Sum(d=>long.Parse(S(d!["totals"]!,"recordedRevenue"),System.Globalization.CultureInfo.InvariantCulture)).ToString(System.Globalization.CultureInfo.InvariantCulture));
        }
        Totals(T(await f.Report()),"26000","21500","21500","47500",5474);
    }
    [Fact] public async Task RR30_ApprovalVisibility()
    {
        await f.Reset();await f.Product("A");await f.Sale(100);var line=await f.Count("A");
        await f.Data.SqlAsync($"UPDATE inventory.stock_counts SET status='submitted',approved_at=NULL,approved_by=NULL WHERE id=(SELECT count_id FROM inventory.count_lines WHERE id={line});");
        await using var c=new SqlConnection(f.Data.ConnectionString);await c.OpenAsync();await using var tx=(SqlTransaction)await c.BeginTransactionAsync();
        await using var q=new SqlCommand($"SET QUOTED_IDENTIFIER ON;UPDATE inventory.stock_counts SET status='approved',approved_at='2026-12-01T01:00:00',approved_by={f.Data.OwnerId} WHERE id=(SELECT count_id FROM inventory.count_lines WHERE id={line});",c,tx);await q.ExecuteNonQueryAsync();
        Totals(T(await f.Report()),"100","0","0","100",10000);
        var readers=Enumerable.Range(0,8).Select(_=>f.Report()).ToArray();await tx.CommitAsync();
        foreach(var r in (await Task.WhenAll(readers)).Append(await f.Report()))
        {
            var approved=N(T(r),"unrecordedLineCount")==1;
            Totals(T(r),"100",approved?"100":"0",approved?"100":"0",approved?"200":"100",approved?5000:10000);
            Totals(r["days"]![0]!["totals"]!,"100",approved?"100":"0",approved?"100":"0",approved?"200":"100",approved?5000:10000);
            Assert.Equal(approved?1:0,N(T(r),"countDocumentCount"));Assert.Equal(approved?1:0,N(T(r),"unrecordedProductCount"));
        }
        Totals(T(await f.Report()),"100","100","100","200",5000);
    }
}
