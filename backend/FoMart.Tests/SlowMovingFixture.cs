using System.Net.Http.Headers;
using System.Text.Json.Nodes;
using FoMart.Api.Controllers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace FoMart.Tests;

// Clock chỉ thay trong test host, không thêm tùy chọn thay giờ vào production.
public sealed class ReportTestClock : TimeProvider
{
    public int ReadCount { get; private set; }
    public DateTimeOffset Now { get; set; } = DateTimeOffset.Parse("2026-12-03T05:00:00Z", global::System.Globalization.CultureInfo.InvariantCulture);
    public override DateTimeOffset GetUtcNow() { ReadCount++; return Now; }
}
// Hai WebApplicationFactory phải tuần tự vì bootstrap Serilog dùng Log.Logger static.
[CollectionDefinition("ReportWebHosts")]
public sealed class ReportWebHostsDefinition;
public sealed class SlowMovingFixture : IAsyncLifetime
{
    public GrossProfitFixture Data { get; } = new();
    public ReportTestClock Clock { get; } = new();
    private WebApplicationFactory<ReportController>? app;
    private HttpClient client = null!;
    internal HttpClient TestClient => client;
    public Dictionary<string, int> Products { get; } = [];
    public Dictionary<string, int> Units { get; } = [];

    // Dùng pipeline API thật/JWT thật, SQL container riêng, thay duy nhất clock.
    public async Task InitializeAsync()
    {
        await Data.InitializeAsync();
        app = new WebApplicationFactory<ReportController>().WithWebHostBuilder(builder =>
        {
            builder.UseContentRoot(Path.Combine(Data.Root, "backend/FoMart.Api"));
            builder.UseEnvironment("Development");
            builder.UseSetting("ConnectionStrings:FoMart", Data.ConnectionString);
            builder.UseSetting("Jwt:SigningKey", "FoMart-testcontainers-only-signing-key-at-least-32");
            builder.ConfigureTestServices(services => { services.RemoveAll<TimeProvider>(); services.AddSingleton<TimeProvider>(Clock); });
        });
        client = app.CreateClient();
    }
    // Endpoint đọc theo clock cố định, quyền bằng token API thật.
    public async Task<JsonNode> Report(string query = "", int status = 200, string? token = null, string endpoint = "/api/reports/slow-moving")
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, endpoint + query);
        if ((token ?? Data.OwnerToken).Length > 0) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token ?? Data.OwnerToken);
        using var response = await client.SendAsync(request);
        var body = await response.Content.ReadAsStringAsync();
        Assert.True((int)response.StatusCode == status, $"Expected {status}, actual {(int)response.StatusCode}: {body}");
        return JsonNode.Parse(body)!["dataResponse"] ?? new JsonObject();
    }
    // Đảo lượng tồn fixture qua chứng từ count_adjust; không UPDATE stock hoặc xóa sổ.
    public async Task Reset()
    {
        Clock.Now = DateTimeOffset.Parse("2026-12-03T05:00:00Z", System.Globalization.CultureInfo.InvariantCulture);
        await Data.ResetAsync();
        await Data.SqlAsync($"""
            DECLARE @p INT,@lot INT,@loc INT,@q INT,@c INT,@line INT;
            DECLARE stocks CURSOR LOCAL FAST_FORWARD FOR SELECT product_id,lot_id,location_id,qty FROM inventory.stock WHERE qty<>0;
            OPEN stocks; FETCH NEXT FROM stocks INTO @p,@lot,@loc,@q;
            WHILE @@FETCH_STATUS=0 BEGIN
              INSERT inventory.stock_counts(scope_type,status,created_by,submitted_by,submitted_at,approved_by,approved_at)
                VALUES('full','approved',{Data.OwnerId},{Data.OwnerId},SYSUTCDATETIME(),{Data.OwnerId},SYSUTCDATETIME()); SET @c=SCOPE_IDENTITY();
              INSERT inventory.count_lines(count_id,product_id,location_id,system_qty,moves_during,counted_qty,reason)
                VALUES(@c,@p,@loc,@q,0,0,'other'); SET @line=SCOPE_IDENTITY();
              INSERT inventory.stock_moves(product_id,lot_id,location_id,qty_change,unit_cost,doc_type,count_line_id,user_id)
                SELECT @p,@lot,@loc,-@q,unit_cost,'count_adjust',@line,{Data.OwnerId} FROM inventory.lots WHERE id=@lot;
              FETCH NEXT FROM stocks INTO @p,@lot,@loc,@q;
            END CLOSE stocks; DEALLOCATE stocks;
            """);
        Products.Clear(); Units.Clear();
    }
    // Danh mục mới cho mỗi case; ID tăng dần theo thứ tự fixture.
    public async Task Product(string key)
    {
        var p = await Data.SendAsync("/api/products", HttpMethod.Post, new { name = "SM " + key, units = new[] { new { name = "chai", factor = 1, salePrice = 1000, isBase = true, isDefaultPurchase = true } } }, 201);
        Products[key] = p!["id"]!.GetValue<int>(); Units[key] = p["units"]![0]!["id"]!.GetValue<int>(); Data.Products["SM" + key] = Products[key];
    }
    // Lô và chứng từ fixture có nhãn; trigger stock_moves áp dụng tồn như production.
    public Task Stock(string key, int qty, int location = 1) => Data.SqlAsync(StockSql(key, qty, location));
    // Batch dùng cả trong transaction barrier để kiểm tra snapshot nhất quán.
    public string StockSql(string key, int qty, int location = 1) => $"""
        DECLARE @lot INT,@c INT,@line INT;
        INSERT inventory.lots(product_id,kind,unit_cost,received_at) VALUES({Products[key]},'count_adjust',1,'2026-12-03T01:00:00'); SET @lot=SCOPE_IDENTITY();
        INSERT inventory.stock_counts(scope_type,status,created_by,submitted_by,submitted_at,approved_by,approved_at)
          VALUES('full','approved',{Data.OwnerId},{Data.OwnerId},SYSUTCDATETIME(),{Data.OwnerId},SYSUTCDATETIME()); SET @c=SCOPE_IDENTITY();
        INSERT inventory.count_lines(count_id,product_id,location_id,system_qty,moves_during,counted_qty,reason,adjust_unit_cost)
          VALUES(@c,{Products[key]},{location},{(qty < 0 ? -qty : 0)},0,{(qty > 0 ? qty : 0)},'other',1); SET @line=SCOPE_IDENTITY();
        INSERT inventory.stock_moves(product_id,lot_id,location_id,qty_change,unit_cost,doc_type,count_line_id,user_id)
          VALUES({Products[key]},@lot,{location},{qty},1,'count_adjust',@line,{Data.OwnerId});
        """;
    // Snapshot độc lập để phát hiện cả ghi kho cân bằng mà ledger-check không phát hiện.
    public async Task<string> Audit()
    {
        await using var connection = new Microsoft.Data.SqlClient.SqlConnection(Data.ConnectionString);
        await connection.OpenAsync();
        await using var command = new Microsoft.Data.SqlClient.SqlCommand("""
            SELECT (SELECT (SELECT id,qty_change FROM inventory.stock_moves ORDER BY id FOR JSON PATH) AS moves,
              (SELECT id,status,paid_at FROM sales.sales ORDER BY seq FOR JSON PATH) AS sales,
              (SELECT id,sale_id,product_id,unit_id,name_snapshot,qty,unit_price,line_total,base_qty,cost_total FROM sales.sale_lines ORDER BY id FOR JSON PATH) AS saleLines,
              (SELECT lot_id,location_id,qty FROM inventory.stock ORDER BY lot_id,location_id FOR JSON PATH) AS stock
            FOR JSON PATH,WITHOUT_ARRAY_WRAPPER) AS SnapshotJson
            """, connection);
        return (string)(await command.ExecuteScalarAsync())!;
    }
    // Sale fixture lịch sử không dùng service report để tạo expected.
    public Task<Guid> Sale(string key, string at, string status = "paid", string method = "cash") => Data.LineAsync("SM" + key, 0, null, at, status: status, method: method);
    public async Task F1()
    {
        await Reset();
        foreach (var key in new[] { "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "P" }) await Product(key);
        foreach (var (key, qty) in new[] { ("A",10),("B",12),("B",12),("C",5),("D",7),("F",-1),("G",2),("H",10),("I",2),("J",4),("L",6),("M",8),("P",1) }) await Stock(key,qty);
        await Stock("G",-5,2); await Stock("H",-3,2);
        await Sale("B","2026-11-03T16:59:59.999"); await Sale("C","2026-11-03T17:00:00"); await Sale("D","2026-12-03T03:00:00");
        await Sale("E","2026-10-04T03:00:00"); await Sale("H","2026-11-01T03:00:00"); await Sale("J","2026-11-01T11:00:00");
        await Sale("L","2026-11-02T04:00:00"); await Sale("L","2026-11-30T04:00:00","pending_payment");
        await Sale("M","2026-11-03T01:00:00"); await Sale("M","2026-11-30T04:00:00","cancelled"); await Sale("P","2026-11-02T23:00:00");
        await Data.SqlAsync($"UPDATE catalog.products SET status='inactive' WHERE id={Products["I"]}; UPDATE catalog.products SET name=N'Nước mẫu' WHERE id IN ({Products["A"]},{Products["J"]}); UPDATE sales.sale_lines SET base_qty=NULL WHERE product_id={Products["P"]};");
    }
    // Dọn cả hai host và container ngay cả khi có assertion fail.
    public async Task DisposeAsync() { client?.Dispose(); if (app is not null) await app.DisposeAsync(); await Data.DisposeAsync(); }
}
