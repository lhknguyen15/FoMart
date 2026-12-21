using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

// UC-11, 8840f50. Dedicated store, independent of other browser suites.
public sealed class SettingsFixture : IAsyncLifetime
{
    public GrossProfitFixture Db { get; } = new();
    public Guid Pending { get; private set; }
    public int Receipt { get; private set; }
    public async Task InitializeAsync()
    {
        await Db.InitializeAsync();
        var a = Db.Products["A"];
        var b = Db.Products["B"];
        var c = Db.Products["C"];
        await Db.SqlAsync($"""
            UPDATE catalog.products SET min_stock=CASE WHEN id={a} THEN 10 ELSE 0 END;
            UPDATE catalog.products SET track_expiry=1 WHERE id={c};
            UPDATE catalog.product_units SET is_default_purchase=0 WHERE product_id IN ({a},{b});
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_default_purchase,is_active)
              VALUES({a},N'lốc',6,6000,1,1),({b},N'lốc',6,6000,1,1);
            """);
        var sale = await Db.LineAsync("A",28000,14000);
        Pending = await Db.LineAsync("C",37000,null,method:"transfer",status:"pending_payment");
        await Db.SqlAsync($"""
            UPDATE sales.sales SET paid_at=DATEADD(minute,-1,SYSUTCDATETIME()) WHERE id='{sale}';
            UPDATE sales.sale_lines SET base_qty=28,qty=28,unit_price=1000 WHERE sale_id='{sale}';
            """);
        async Task<int> Unit(int product, int factor) =>
            (await Db.SendAsync("/api/products/" + product))!["units"]!.AsArray()
                .Single(u => u!["factor"]!.GetValue<int>() == factor)!["id"]!.GetValue<int>();
        async Task<int> Receive(object[] lines)
        {
            var draft = await Db.SendAsync("/api/goods-receipts", HttpMethod.Post, new { locationId = 1, lines }, 201);
            var id = draft!["id"]!.GetValue<int>();
            await Db.SendAsync($"/api/goods-receipts/{id}/complete", HttpMethod.Post, new { confirmExpiryWarning = true });
            return id;
        }
        await Receive([new { unitId = await Unit(a,1), qty = 3, unitPrice = 500 }]);
        Receipt = await Receive([new { unitId = await Unit(b,6), qty = 2, unitPrice = 30000 }]);
        var unitId = await Unit(c,1);
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
        foreach (var days in new[] { -1, 0, 6, 7 })
            await Receive([new { unitId, qty = 1, unitPrice = 5000, expiryDate = today.AddDays(days) }]);
    }
    public Task DisposeAsync() => Db.DisposeAsync();
}

[Collection("ReportWebHosts")]
public sealed class StoreSettingsTests(SettingsFixture fixture) : IClassFixture<SettingsFixture>
{
    private GrossProfitFixture Db => fixture.Db;
    private const string Settings = "/api/stores/settings";
    private const string Public = "/api/stores";
    private const string Payment = "/api/stores/payment";
    private async Task<JsonObject> Read() => (await Db.SendAsync(Settings))!.AsObject();
    private async Task<JsonObject> Input()
    {
        var data = await Read();
        data["name"] = " Tạp hóa Mẫu ";
        data["phone"] = " 0901100001 ";
        data["address"] = " Đà Nẵng ";
        data["payment"] = new JsonObject { ["bankBin"] = "970415", ["accountNo"] = "0000000001", ["accountName"] = " TIEM THU NGHIEM " };
        data["expiryWarnDays"] = 8;
        data["reorderCoverDays"] = 10;
        data["staffCanSeeCost"] = false;
        return data;
    }
    private Task<JsonNode?> Save(JsonObject input, int status = 200) => Db.SendAsync(Settings,HttpMethod.Put,input,status);
    private async Task<string> Scalar(string sql)
    {
        await using var connection = new SqlConnection(Db.ConnectionString);
        await connection.OpenAsync();
        await using var cmd = new SqlCommand(sql,connection);
        return (await cmd.ExecuteScalarAsync())!.ToString()!;
    }

    [Fact]
    public async Task A01_Permissions()
    {
        foreach (var token in new[] { "", Db.StaffToken })
        {
            var status = token == "" ? 401 : 403;
            await Db.SendAsync(Settings, status: status, token: token);
            await Db.SendAsync(Settings, HttpMethod.Put, new { }, status, token);
        }
        await Db.SendAsync(Payment,status:401,token:"");
        var data = (await Db.SendAsync(Public,token:""))!.AsObject();
        Assert.Equal(4, data.Count);
        Assert.All(data, field => Assert.True(field.Key is "name" or "phone" or "address" or "hasBankAccount"));
    }

    [Fact]
    public async Task A02_IncompleteBank()
    {
        await Db.SqlAsync("UPDATE core.stores SET bank_bin=NULL,bank_account_no='0000000001',bank_account_name=NULL");
        Assert.False((await Db.SendAsync(Public,token:""))!["hasBankAccount"]!.GetValue<bool>());
        await Db.SendAsync(Payment,status:404);
        Assert.Equal("0000000001",(await Read())["payment"]!["accountNo"]!.ToString());
    }

    [Fact]
    public async Task A03_A06_SaveAndDisable()
    {
        var input = await Input();
        input["updatedBy"] = -1;
        input["salesLookbackDays"] = 99;
        input.Remove("idleLockMinutes"); // Client trước NFR-09 giữ nguyên cấu hình hiện có.
        input["countIntervalDays"] = 99;
        var saved = (await Save(input))!;
        Assert.NotEqual(input["version"]!.ToString(), saved["version"]!.ToString());
        Assert.True(JsonNode.DeepEquals(saved,await Read()));
        var info = await Db.SendAsync(Public, token:"");
        Assert.Equal("Tạp hóa Mẫu", info!["name"]!.ToString());
        Assert.Equal("Đà Nẵng", info["address"]!.ToString());
        Assert.Equal("0901100001",info["phone"]!.ToString());
        Assert.True(info["hasBankAccount"]!.GetValue<bool>());
        var pay = await Db.SendAsync(Payment,token:Db.StaffToken);
        Assert.Equal("0000000001",pay!["accountNo"]!.ToString());
        Assert.Equal("TIEM THU NGHIEM",pay["accountName"]!.ToString());
        Assert.Equal("1",await Scalar($"SELECT COUNT(*) FROM core.stores WHERE updated_by={Db.OwnerId} AND updated_at IS NOT NULL AND sales_lookback_days=14 AND idle_lock_minutes=15 AND count_interval_days=30"));
        var off = await Read();
        off.Remove("payment");
        await Save(off,400);
        off["payment"] = null;
        off["address"] = " ";
        off["phone"] = null;
        await Save(off);
        Assert.Equal("1",await Scalar("SELECT COUNT(*) FROM core.stores WHERE bank_bin IS NULL AND bank_account_name IS NULL AND bank_account_no IS NULL AND phone IS NULL AND address IS NULL"));
        await Db.SendAsync(Payment,status:404);
        Assert.False((await Db.SendAsync(Public))!["hasBankAccount"]!.GetValue<bool>());
    }

    [Fact]
    public async Task A04_A05_A07_BoundariesAndMissingFields()
    {
        var initial = await Read();
        var input = await Input();
        async Task Invalid(string field, JsonNode? value, bool remove = false)
        {
            var data = input.DeepClone().AsObject();
            var target = field is "bankBin" or "accountNo" or "accountName" ? data["payment"]!.AsObject() : data;
            if (remove) target.Remove(field); else target[field] = value;
            await Save(data,400);
        }
        foreach (var key in new[] { "name","address","phone","payment","bankBin","accountNo","accountName","staffCanSeeCost","expiryWarnDays","reorderCoverDays" })
            await Invalid(key,null,true);
        await Invalid("name","  ");
        await Invalid("name",new string('a',151));
        await Invalid("address",new string('b',301));
        foreach (var p in new[] { "1234567","1234567890123456","12+345678","abcdefghi" }) await Invalid("phone",p);
        foreach (var bin in new[] { "12345","1234567","abcd12" }) await Invalid("bankBin",bin);
        foreach (var account in new[] { "",new string('0',31),"12 3","123a" }) await Invalid("accountNo",account);
        await Invalid("accountName"," ");
        await Invalid("accountName",new string('A',101));
        await Invalid("staffCanSeeCost",null);
        foreach (var key in new[] { "expiryWarnDays","reorderCoverDays" })
        {
            foreach (var n in new[] { -1,0,366 }) await Invalid(key,n);
            await Invalid(key,1.5);
            await Invalid(key,null);
        }
        Assert.True(JsonNode.DeepEquals(initial,await Read()));
        foreach (var high in new[] { false,true })
        {
            var data = await Input();
            data["name"] = new string('a',high ? 150 : 1);
            data["address"] = new string('b',300);
            data["phone"] = high ? "+12345678901234" : "01234567";
            data["payment"]!["accountNo"] = new string('0',high ? 30 : 1);
            data["payment"]!["accountName"] = new string('A',high ? 100 : 1);
            data["expiryWarnDays"] = high ? 365 : 1;
            data["reorderCoverDays"] = high ? 365 : 1;
            await Save(data);
        }
    }

    [Fact]
    public async Task A08_A09_ConcurrentAndRollback()
    {
        var left = await Input();
        left.Remove("version");
        await Save(left,409);
        left = await Input();
        var right = left.DeepClone().AsObject();
        right["name"] = "B";
        right["expiryWarnDays"] = 21;
        async Task<int> Send(JsonObject body)
        {
            using var req = new HttpRequestMessage(HttpMethod.Put,Settings) { Content = JsonContent.Create(body) };
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer",Db.OwnerToken);
            using var res = await Db.Client.SendAsync(req);
            return (int)res.StatusCode;
        }
        var status = await Task.WhenAll(Send(left),Send(right));
        Assert.Equal<int>([200,409],status.Order());
        await Save(left,409);
        var result = await Read();
        Assert.Equal(status[0] == 200 ? "Tạp hóa Mẫu" : "B",result["name"]!.ToString());
        Assert.Equal(status[0] == 200 ? 8 : 21,result["expiryWarnDays"]!.GetValue<int>());
        await Db.SqlAsync("CREATE TRIGGER core.reject_settings ON core.stores AFTER UPDATE AS THROW 51001,'settings failure',1;");
        try { await Save(await Input(),500); }
        finally { await Db.SqlAsync("DROP TRIGGER core.reject_settings"); }
        Assert.True(JsonNode.DeepEquals(result,await Read()));
    }

    [Fact]
    public async Task A10_A11_A12_A13_A14_Downstream()
    {
        var before = await Scalar("SELECT COUNT(*) FROM inventory.stock_moves");
        foreach (var (expiry,cover,near,qty,visible) in new[] { (7,7,2,"2",false),(8,10,3,"3",true),(1,1,1,(string?)null,false) })
        {
            var input = await Input();
            input["expiryWarnDays"] = expiry;
            input["reorderCoverDays"] = cover;
            input["staffCanSeeCost"] = visible;
            await Save(input);
            var summary = await Db.SendAsync("/api/stock/expiry-summary",token:Db.StaffToken);
            Assert.Equal(near,summary!["nearLots"]!.GetValue<int>());
            Assert.Equal(1,summary["expiredLots"]!.GetValue<int>());
            Assert.Equal(visible,summary["nearValue"] != null);
            var items = (await Db.SendAsync("/api/purchase-orders/suggestions"))!["items"]!.AsArray();
            Assert.Equal(qty,items.Single(i => i!["productId"]!.GetValue<int>() == Db.Products["A"])!["suggestedQty"]?.ToString());
            var receipt = await Db.SendAsync("/api/goods-receipts/" + fixture.Receipt,token:Db.StaffToken);
            Assert.Equal(!visible,receipt!["pricesHidden"]!.GetValue<bool>());
            var lots = (await Db.SendAsync("/api/stock?productId="+Db.Products["B"],token:Db.StaffToken))!["items"]!.AsArray();
            Assert.Equal(visible ? 5000m : (decimal?)null,lots.Single()!["unitCost"]?.GetValue<decimal>());
            await Db.SendAsync("/api/reports/gross-profit?from=2026-11-29&to=2026-11-30",status:403,token:Db.StaffToken);
            await Db.SendAsync("/api/reports/inventory-value",status:403,token:Db.StaffToken);
            await Db.SendAsync(Settings,status:403,token:Db.StaffToken);
        }
        Assert.Equal(before,await Scalar("SELECT COUNT(*) FROM inventory.stock_moves"));
        Assert.Equal("pending_payment",await Scalar($"SELECT status FROM sales.sales WHERE id='{fixture.Pending}' AND total=37000"));
    }
}
