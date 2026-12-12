using System.Globalization;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

// UC-03, 63c19d5. Dữ liệu riêng trong SQL Server Testcontainers. ID ví dụ luôn ánh xạ sang ID thật.
public sealed class PurchaseOrderFixture : IAsyncLifetime
{
    public OrderSuggestionsFixture Seed { get; } = new();
    public GrossProfitFixture Db => Seed.Db;
    public int An { get; private set; }
    public int Binh { get; private set; }
    public int Old { get; private set; }
    public int Orange => Seed.Id("A");
    public int Milk => Seed.Id("B");
    public int Noodles => Seed.Id("C");
    public int Tea => Seed.Id("D");
    public int Other => Seed.Id("E");
    public int Pack { get; private set; }
    public int Case { get; private set; }
    public int Box { get; private set; }
    public int Four { get; private set; }
    public string SecondOwner { get; private set; } = "";
    public const string Path = "/api/purchase-orders";

    public async Task InitializeAsync()
    {
        await Seed.Host.InitializeAsync();
        await Seed.Host.Reset();
        Seed.Host.Clock.Now = new DateTimeOffset(2026,12,12,5,0,0,TimeSpan.Zero);
        await Db.SqlAsync("""
            UPDATE catalog.products SET min_stock=0;
            UPDATE core.stores SET reorder_cover_days=7;
            INSERT catalog.suppliers(name,is_active) VALUES(N'An',1),(N'Bình',1),(N'Cũ',0);
            INSERT auth.users(name,phone,password_hash,role)
            SELECT N'Chủ thứ hai','0900999999',password_hash,'owner' FROM auth.users WHERE phone='0900000001';
            """);
        var owner = await Db.SendAsync("/api/auth/login", HttpMethod.Post,
            new { phone="0900999999", password="Test@123" }, token:"");
        SecondOwner = owner!["accessToken"]!.GetValue<string>();
        An = await Number("SELECT MAX(id) FROM catalog.suppliers WHERE name=N'An'");
        Binh = await Number("SELECT MAX(id) FROM catalog.suppliers WHERE name=N'Bình'");
        Old = await Number("SELECT MAX(id) FROM catalog.suppliers WHERE name=N'Cũ'");
        foreach (var key in "ABCDE") await Seed.Host.Product(key.ToString());
        await Db.SqlAsync($"""
            UPDATE p SET name=v.label,default_supplier_id=v.supplier,min_stock=v.minimum
            FROM catalog.products p JOIN (VALUES
              ({Orange},N'Nước cam',{An},10),({Milk},N'Sữa tươi',{An},8),
              ({Noodles},N'Mì gà',{Binh},5),({Tea},N'Trà xanh',NULL,3),
              ({Other},N'Nước cam',{Binh},0)) v(id,label,supplier,minimum) ON v.id=p.id;
            UPDATE catalog.product_units SET
              name=CASE product_id WHEN {Milk} THEN N'hộp' WHEN {Noodles} THEN N'gói' WHEN {Tea} THEN N'chai' ELSE N'lon' END,
              is_default_purchase=IIF(product_id={Tea},1,0)
            WHERE product_id BETWEEN {Orange} AND {Other};
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_default_purchase)
            VALUES ({Orange},N'lốc',6,6000,1),({Orange},N'thùng',24,24000,0),
              ({Milk},N'lốc',6,6000,1),({Noodles},N'thùng',30,30000,1),({Other},N'lốc',4,4000,1);
            """);
        Pack = await Unit(Orange,6);
        Case = await Unit(Orange,24);
        Box = await Unit(Noodles,30);
        Four = await Unit(Other,4);
        await Seed.Host.Stock("A",3);
        await Seed.Host.Stock("B",2);
        await Seed.Host.Stock("C",50);
        await Seed.Host.Stock("D",1);
        await Seed.Sale("A",32);
        await Seed.Sale("B",28);
        await Seed.Sale("D",7);
    }

    public Task DisposeAsync() => Seed.DisposeAsync();
    public async Task<int> Number(string sql)
    {
        await using var c = new SqlConnection(Db.ConnectionString);
        await c.OpenAsync();
        await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql,c);
        return Convert.ToInt32(await cmd.ExecuteScalarAsync(), CultureInfo.InvariantCulture);
    }

    public Task<int> Unit(int product,int factor) =>
        Number($"SELECT id FROM catalog.product_units WHERE product_id={product} AND factor={factor}");

    public static JsonObject Line(int product,int unit,int factor,int qty) =>
        new() { ["productId"]=product, ["unitId"]=unit, ["factor"]=factor, ["qty"]=qty };

    public JsonObject F1() => new()
    {
        ["requestId"]=Guid.NewGuid().ToString(), ["supplierId"]=An, ["note"]="  Gọi trước khi giao  ",
        ["lines"]=new JsonArray(Line(Orange,Pack,6,4), Line(Noodles,Box,30,2))
    };

    public JsonObject F2() => new()
    {
        ["requestId"]=Guid.NewGuid().ToString(), ["supplierId"]=Binh,
        ["lines"]=new JsonArray(Line(Tea,Seed.Host.Units["D"],1,3),Line(Other,Four,4,1))
    };

    public Task<int> Orders() => Number("SELECT COUNT(*) FROM purchasing.purchase_orders");

    public async Task<(int Status,JsonNode? Envelope)> Send(string suffix="",JsonObject? body=null,string? token=null)
    {
        using var request = new HttpRequestMessage(body is null ? HttpMethod.Get : HttpMethod.Post,Path+suffix);
        if (token != "") request.Headers.Authorization = new AuthenticationHeaderValue("Bearer",token ?? Db.OwnerToken);
        if (body is not null) request.Content = JsonContent.Create(body);
        using var response = await Seed.Host.TestClient.SendAsync(request);
        var text = await response.Content.ReadAsStringAsync();
        return ((int)response.StatusCode,string.IsNullOrWhiteSpace(text) ? null : JsonNode.Parse(text));
    }

    public async Task<JsonNode> Expect(int status,string suffix="",JsonObject? body=null,string? token=null)
    {
        var result = await Send(suffix,body,token);
        Assert.True(status==result.Status,$"{(body is null ? "GET" : "POST")} {Path}{suffix}: expected {status}, actual {result.Status}");
        // Không tính route 404 rỗng là lỗi nghiệp vụ 404 hợp lệ.
        Assert.NotNull(result.Envelope);
        Assert.Equal(status,result.Envelope["statusCode"]!.GetValue<int>());
        Assert.False(string.IsNullOrWhiteSpace(result.Envelope["message"]?.GetValue<string>()));
        if (status is 401 or 403) Assert.Null(result.Envelope["dataResponse"]);
        return result.Envelope["dataResponse"] ?? new JsonObject();
    }

    public Task<JsonNode> Post(JsonObject body,int status=201,string? token=null) => Expect(status,body:body,token:token);

    public async Task Reject(JsonObject body,int status)
    {
        var orders = await Orders();
        var lines = await Number("SELECT COUNT(*) FROM purchasing.purchase_order_lines");
        await Post(body,status);
        Assert.Equal(orders,await Orders());
        Assert.Equal(lines,await Number("SELECT COUNT(*) FROM purchasing.purchase_order_lines"));
    }

    public Task<int> Legacy(int unit,int product,int supplier,string status="ordered") => Number($"""
        DECLARE @order int;
        INSERT purchasing.purchase_orders(supplier_id,created_by,status,cancelled_by,cancelled_at)
        VALUES({supplier},{Db.OwnerId},'{status}',IIF('{status}'='cancelled',{Db.OwnerId},NULL),
          IIF('{status}'='cancelled',SYSUTCDATETIME(),NULL));
        SET @order=SCOPE_IDENTITY();
        INSERT purchasing.purchase_order_lines(purchase_order_id,product_id,unit_id,qty,received_qty)
        VALUES(@order,{product},{unit},4,CASE '{status}' WHEN 'partial' THEN 1 WHEN 'received' THEN 4 ELSE 0 END);
        SELECT @order;
        """);
}
