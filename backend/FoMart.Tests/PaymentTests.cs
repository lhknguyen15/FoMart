using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using Xunit;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
public sealed class PaymentTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    private const string Settings = "/api/stores/settings";
    private const string Root = "/api/payments";

    [Fact]
    public async Task StalePendingCancellationCannotReversePaidSale()
    {
        var sale = await Sale();
        var path = $"/api/sales/{sale.Id}";
        await db.SendAsync(path + "/confirm-payment", HttpMethod.Post, new { });
        await db.SendAsync(path + "/cancel", HttpMethod.Post, new { reason = "Stale", expectedStatus = "pending_payment" }, 409);
        await Check(sale, "paid", 0, 7);
        var body = new { reason = "Duplicate", expectedStatus = "paid" };
        await db.SendAsync(path + "/cancel", HttpMethod.Post, body, 403, db.StaffToken);
        await db.SendAsync(path + "/cancel", HttpMethod.Post, body);
        await Check(sale, "cancelled", 8, 7);
    }

    [Fact]
    public async Task StalePendingCancellationRequiresCurrentPartialPayment()
    {
        var sale = await Sale();
        var path = $"/api/sales/{sale.Id}/cancel";
        var payment = Body(sale.Code, 65000);
        await Send(payment);
        await db.SendAsync(path, HttpMethod.Post, new { reason = "Stale", expectedStatus = "pending_payment" }, 409);
        await db.SendAsync(path, HttpMethod.Post, new { reason = "Stale", expectedStatus = "pending_payment", expectedPaymentVersion = "old" }, 409);
        await Check(sale, "pending_payment", 3, 12);
        var row = await Find(payment);
        Assert.Equal("underpaid", row["status"]!.ToString());
        await db.SendAsync(path, HttpMethod.Post, new { reason = "Refund", expectedStatus = "pending_payment",
            expectedPaymentVersion = row["version"]!.ToString() }, 200, db.StaffToken);
        Assert.Equal("refund_needed", (await Find(payment))["status"]!.ToString());
    }
    private const string Secret = "FoMart-only-testcontainer-signing-secret";
    private async Task Enable(bool enabled = true)
    {
        var form = (await db.SendAsync(Settings))!.AsObject();
        form["payment"] = new JsonObject { ["bankBin"]="970436", ["accountNo"]="001234567890", ["accountName"]="TEST" };
        form["sePayEnabled"] = enabled;
        var saved = await db.SendAsync(Settings, HttpMethod.Put, form);
        Assert.Equal(enabled, saved!["sePayEnabled"]?.GetValue<bool>());
    }

    private async Task<(Guid Id,string Code,int Product)> Sale(bool expired=false, bool prechecked=false)
    {
        await Enable();
        var p = await db.SendAsync("/api/products", HttpMethod.Post, new {
            name="Milk " + Guid.NewGuid(), trackExpiry=true, units=new[] {new {name="box",factor=1,isBase=true,isDefaultPurchase=true,salePrice=10000}}
        },201);
        int unitId = p!["units"]![0]!["id"]!.GetValue<int>();
        foreach (var loc in new[]{1,2})
        {
            int shelf = expired ? 8 : 3;
            var line = new {unitId, qty=loc==1?shelf:15-shelf, unitPrice=8000, lotNo=loc==1?"K":"W",
                expiryDate=DateOnly.FromDateTime(DateTime.UtcNow.AddDays(expired?-5:5*loc))};
            var draft = await db.SendAsync("/api/goods-receipts",HttpMethod.Post,new {locationId=loc,lines=new[]{line}},201);
            await db.SendAsync($"/api/goods-receipts/{draft!["id"]}/complete",HttpMethod.Post,new {confirmExpiryWarning=true});
        }
        var id = Guid.CreateVersion7();
        var sale = await db.SendAsync("/api/sales",HttpMethod.Post,new {id,paymentMethod="transfer",lines=new[]{new{unitId,qty=8,confirmExpired=prechecked}}},201,db.StaffToken);
        return (id,sale!["code"]!.ToString(),p["id"]!.GetValue<int>());
    }

    private static JsonObject Body(string code,int amount=80000) => new() {
        ["id"]=Random.Shared.NextInt64(1000000000,9999999999), ["gateway"]="Vietcombank",
        ["accountNumber"]="001234567890", ["transferType"]="in", ["transferAmount"]=amount,
        ["content"]="CK " + code.ToLowerInvariant() + " tai quay", ["subAccount"]="",
        ["transactionDate"]=DateTime.UtcNow.AddHours(7).ToString("yyyy-MM-dd HH:mm:ss",CultureInfo.InvariantCulture)
    };
    private async Task Send(JsonObject body,int expected=200,int skew=0,bool tamper=false)
    {
        string raw=body.ToJsonString();
        long timestamp=DateTimeOffset.UtcNow.ToUnixTimeSeconds()+skew;
        var signature=HMACSHA256.HashData(Encoding.UTF8.GetBytes(Secret), Encoding.UTF8.GetBytes($"{timestamp}.{raw}"));
        using var req = new HttpRequestMessage(HttpMethod.Post,Root+"/sepay/webhook");
        req.Headers.Add("X-SePay-Timestamp",timestamp.ToString(CultureInfo.InvariantCulture));
        req.Headers.Add("X-SePay-Signature","sha256="+Convert.ToHexString(signature));
        req.Content=new StringContent(raw+(tamper?" ":""),Encoding.UTF8,"application/json");
        using var response=await db.Client.SendAsync(req);
        Assert.Equal(expected,(int)response.StatusCode);
        if(expected==200) Assert.True(JsonNode.Parse(await response.Content.ReadAsStringAsync())!["success"]!.GetValue<bool>());
    }

    private async Task<JsonNode> Find(JsonObject body)
    {
        var rows=(await db.SendAsync(Root))!["items"]!.AsArray();
        return rows.Single(r=>r!["id"]!.ToString()==body["id"]!.ToString())!;
    }
    private async Task Check((Guid Id,string Code,int Product) s,string status,int shelf,int warehouse)
    {
        var sale=await db.SendAsync("/api/sales/"+s.Id);
        Assert.Equal(status,sale!["status"]!.ToString());
        Assert.Equal(80000,sale["total"]!.GetValue<int>());
        var rows=(await db.SendAsync("/api/products/"+s.Product))!["stocks"]!.AsArray();
        int Qty(int id)=>rows.SingleOrDefault(r=>r!["locationId"]!.GetValue<int>()==id)?["qty"]?.GetValue<int>()??0;
        Assert.Equal(shelf,Qty(1));
        Assert.Equal(warehouse,Qty(2));
        Assert.Empty((await db.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }

    [Fact] public async Task LargeProviderIdsAreLosslessForBrowserAssignment()
    {
        await Enable();
        var body = Body("CK");
        body["id"] = 9007199254740993L;
        await Send(body);
        Assert.Equal("9007199254740993", (await Find(body))["id"]!.GetValue<string>());
    }

    [Fact] public async Task OlderPartialPaymentRemainsVisibleAfterOneHundredSales()
    {
        var sale = await Sale();
        await Send(Body(sale.Code, 65000));
        for (var i = 1; i <= 100; i++)
        {
            var paid = await db.LineAsync(null, 80000, null, method: "transfer");
            await db.SqlAsync($"""
                INSERT sales.payment_transactions(id,fingerprint,amount,occurred_at,received_at,sale_id,status,source)
                VALUES({i},0x00,80000,'2026-01-01','2026-01-01','{paid}','matched','sepay')
                """);
        }
        var updates = (await db.SendAsync(Root + "/updates", token: db.StaffToken))!.AsArray();
        Assert.Contains(updates, p => p!["saleId"]!.GetValue<Guid>() == sale.Id && p["status"]!.ToString() == "underpaid");
    }

    [Fact] public async Task A02_A03_A04_A11_ValidateBeforeWriting()
    {
        await db.SendAsync(Root,status:403,token:db.StaffToken);
        await db.SendAsync(Root,status:401,token:"");
        var s=await Sale();
        var body=Body(s.Code);
        await Send(body,401,tamper:true);
        await Send(body,401,skew:-301);
        await Send(Body(s.Code,0),400);
        foreach(var (field,value) in new[]{("accountNumber","1234567890"),("gateway","BIDV"),("transferType","out")})
        {
            var ignored=Body(s.Code);
            ignored[field]=value;
            await Send(ignored);
        }
        var setting=(await db.SendAsync(Settings))!;
        setting["payment"]!["accountNo"]="00123";
        await db.SendAsync(Settings,HttpMethod.Put,setting,409);
        await Enable(false);
        await Send(body);
        await Enable();
        await Send(body);
        await Check(s,"pending_payment",3,12);
    }

    [Theory]
    [InlineData(65000,"underpaid",15000)]
    [InlineData(80000,"matched",0)]
    [InlineData(85000,"matched",5000)]
    public async Task A06_A08_F1_F2_F3(int amount,string state,int difference)
    {
        var s=await Sale();
        var body=Body(s.Code,amount);
        await Task.WhenAll(Enumerable.Range(0,10).Select(_=>Send(body)));
        var payment=await Find(body);
        Assert.Equal(state,payment["status"]!.ToString());
        Assert.Equal(difference,payment["difference"]!.GetValue<int>());
        body["transferAmount"]=99999;
        await Send(body,409);
        if(amount<80000)
        {
            var extra=Body(s.Code,15000);
            await Send(extra);
            Assert.Equal("review",(await Find(extra))["status"]!.ToString());
            await Check(s,"pending_payment",3,12);
        }
        else await Check(s,"paid",0,7);
    }

    [Fact] public async Task A05_A12_F4_OwnerOnlySingleAssignment()
    {
        var s=await Sale();
        foreach(var code in new[]{s.Code+"9",s.Code+" HD98765432","unknown"})
        {
            var other=Body(code);
            await Send(other);
            Assert.Equal("unmatched",(await Find(other))["status"]!.ToString());
        }
        var body=Body("BANK");
        await Send(body);
        var row=await Find(body);
        var path=$"{Root}/{body["id"]}/assign";
        var input=new {code=s.Code,reason="Verified receipt",version=row["version"]!.ToString()};
        await db.SendAsync(path,HttpMethod.Post,input,403,db.StaffToken);
        await db.SendAsync(path,HttpMethod.Post,input);
        await db.SendAsync(path,HttpMethod.Post,input,409);
        await Check(s,"paid",0,7);
    }

    [Fact] public async Task A04_A05_UnknownOrAmbiguousPaymentsDoNotSettle()
    {
        var s = await Sale();
        foreach (var (field,value,state) in new[] {
            ("code","HD99999999","unmatched"), ("subAccount","VA-TEST","review"),
            ("transactionDate","2020-01-01 10:00:00","review") })
        {
            var body = Body(s.Code);
            body[field] = value;
            await Send(body);
            Assert.Equal(state, (await Find(body))["status"]!.ToString());
        }
        foreach (var amount in new[] { "-1", "1.5", "9223372036854775808" })
        {
            var invalid = Body(s.Code);
            invalid["transferAmount"] = JsonNode.Parse(amount);
            await Send(invalid, 400);
        }
        await Check(s, "pending_payment", 3, 12);
    }

    [Fact] public async Task A07_PrecheckedTransferStillRequiresFreshInspection()
    {
        var s = await Sale(true, true);
        var b = Body(s.Code);
        await Send(b);
        Assert.Equal("awaiting_check", (await Find(b))["status"]!.ToString());
        await Check(s,"pending_payment",8,7);
    }

    [Fact] public async Task A07_F5_CheckExpiredBeforeSelling()
    {
        var s=await Sale(true);
        var b=Body(s.Code);
        await Send(b);
        Assert.Equal("awaiting_check",(await Find(b))["status"]!.ToString());
        await Check(s,"pending_payment",8,7);
        var path=$"/api/sales/{s.Id}/confirm-payment";
        await db.SendAsync(path,HttpMethod.Post,new {},409);
        await db.SendAsync(path,HttpMethod.Post,new {confirmExpired=true});
        await db.SendAsync(path,HttpMethod.Post,new {confirmExpired=true},409);
        await Check(s,"paid",0,7);
        Assert.Equal("matched",(await Find(b))["status"]!.ToString());
    }

    [Theory]
    [InlineData(6)]
    [InlineData(7)]
    [InlineData(8)]
    public async Task A07_F6_F7_F8(int scenario)
    {
        var s=await Sale();
        var b=Body(s.Code);
        if(scenario==7) await Send(b);
        if(scenario==8) await db.SendAsync($"/api/sales/{s.Id}/confirm-payment",HttpMethod.Post,new{});
        else await db.SendAsync($"/api/sales/{s.Id}/cancel",HttpMethod.Post,new{reason="Wrong sale"});
        await Send(b);
        Assert.Equal(scenario==8?"review":"refund_needed",(await Find(b))["status"]!.ToString());
        await Check(s,scenario==8?"paid":"cancelled",scenario==6?3:scenario==7?8:0,scenario==6?12:7);
    }

    [Fact] public async Task A10_RollbackAndRetry()
    {
        var s = await Sale();
        var body = Body(s.Code);
        await db.SqlAsync("CREATE TRIGGER sales.reject_sepay ON sales.payment_transactions AFTER INSERT AS THROW 51009,'Rollback test',1;");
        try { await Send(body,503); }
        finally { await db.SqlAsync("DROP TRIGGER sales.reject_sepay"); }
        await Check(s,"pending_payment",3,12);
        await Send(body);
        await Send(body);
        await Check(s,"paid",0,7);
    }

    [Fact] public async Task A09_ManualAndProviderRace()
    {
        var s = await Sale();
        var body = Body(s.Code);
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/sales/{s.Id}/confirm-payment");
        request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", db.StaffToken);
        request.Content = new StringContent("{}", Encoding.UTF8, "application/json");
        var manual = db.Client.SendAsync(request);
        await Send(body);
        using var result = await manual;
        Assert.True((int)result.StatusCode is 200 or 409);
        var paid = await db.SendAsync($"/api/sales/{s.Id}");
        Assert.Equal(result.IsSuccessStatusCode ? "manual" : "sepay", paid!["paymentSource"]?.ToString());
        Assert.Equal(result.IsSuccessStatusCode ? "review" : "matched", (await Find(body))["status"]!.ToString());
        await Check(s,"paid",0,7);
    }

    [Fact] public async Task A09_TwoTransfers()
    {
        var s=await Sale();
        var a=Body(s.Code);
        var b=Body(s.Code);
        await Task.WhenAll(Send(a),Send(b));
        var states=new[]{(await Find(a))["status"]!.ToString(),(await Find(b))["status"]!.ToString()};
        Assert.Contains("matched",states);
        Assert.Contains("review",states);
        await Check(s,"paid",0,7);
    }
}
