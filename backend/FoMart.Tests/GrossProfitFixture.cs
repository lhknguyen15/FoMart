using System.Diagnostics;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Testcontainers.MsSql;
using Xunit;

namespace FoMart.Tests;

// Chỉ container riêng; không đọc .env/User Secrets hay kết nối database FoMart của người dùng.
public sealed class GrossProfitFixture : IAsyncLifetime
{
    private readonly MsSqlContainer database = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2022-latest").Build();
    private Process? api;
    public string Root { get; } = FindRoot();
    public HttpClient Client { get; private set; } = null!;
    public string OwnerToken { get; private set; } = "";
    public string StaffToken { get; private set; } = "";
    public int OwnerId { get; private set; }
    public string ConnectionString { get; private set; } = "";
    public string ApiUrl { get; private set; } = "";
    public Dictionary<string, int> Products { get; } = [];

    // Tạo database/container test, migrate SQL thật và khởi động API đã build.
    public async Task InitializeAsync()
    {
        await database.StartAsync();
        ConnectionString = database.GetConnectionString();
        await SqlAsync((await File.ReadAllTextAsync(Path.Combine(Root, "database/00_create_database.sql"))).Replace("N'FoMart'", "N'FoMart_GrossProfitTests'", StringComparison.Ordinal));
        ConnectionString = new SqlConnectionStringBuilder(ConnectionString) { InitialCatalog = "FoMart_GrossProfitTests" }.ConnectionString;
        foreach (var path in Directory.GetFiles(Path.Combine(Root, "database/migrations"), "*.sql").Order()) await ScriptAsync(path);
        await ScriptAsync(Path.Combine(Root, "database/seed/dev_sample_data.sql"));
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        ApiUrl = $"http://127.0.0.1:{port}";
        var start = new ProcessStartInfo("dotnet") { WorkingDirectory = Path.Combine(Root, "backend/FoMart.Api"), UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true };
        start.ArgumentList.Add(Path.Combine(AppContext.BaseDirectory, "FoMart.Api.dll"));
        start.ArgumentList.Add("--urls"); start.ArgumentList.Add(ApiUrl);
        start.Environment["ConnectionStrings__FoMart"] = ConnectionString;
        start.Environment["Jwt__SigningKey"] = "FoMart-testcontainers-only-signing-key-at-least-32";
        start.Environment["ASPNETCORE_ENVIRONMENT"] = "Development";
        start.Environment["SePay__WebhookSecret"] = "FoMart-only-testcontainer-signing-secret";
        start.Environment["SePay__TestLoopback"] = "true";
        start.Environment["RateLimiting__AuthPermitLimit"] = "1000";
        start.Environment["Serilog__MinimumLevel__Default"] = "Error";
        api = Process.Start(start)!;
        api.BeginOutputReadLine(); api.BeginErrorReadLine();
        Client = new HttpClient { BaseAddress = new Uri(ApiUrl) };
        var ready = false;
        for (var i = 0; i < 100; i++)
        {
            try { if ((await Client.GetAsync("/health")).IsSuccessStatusCode) { ready = true; break; } }
            catch (HttpRequestException) { }
            await Task.Delay(200);
        }
        Assert.True(ready, "API test không sẵn sàng; đây là lỗi hạ tầng, không phải red tính năng.");
        var owner = await SendAsync("/api/auth/login", HttpMethod.Post, new { phone = "0900000001", password = "Test@123" }, token: "");
        OwnerToken = owner!["accessToken"]!.GetValue<string>(); OwnerId = owner["user"]!["id"]!.GetValue<int>();
        var staff = await SendAsync("/api/auth/login-pin", HttpMethod.Post, new { phone = "0900000002", pin = "1234" }, token: "");
        StaffToken = staff!["accessToken"]!.GetValue<string>();
        foreach (var name in new[] { "Đồ uống", "Thực phẩm" }) await SqlAsync($"INSERT catalog.categories(name) VALUES(N'{name}');");
        foreach (var name in new[] { "A", "B", "C", "D", "E", "R1", "R2" })
        {
            var p = await SendAsync("/api/products", HttpMethod.Post, new { name = "GP " + name, units = new[] { new { name = "chai", factor = 1, salePrice = 1000, isBase = true, isDefaultPurchase = true } } }, 201);
            Products[name] = p!["id"]!.GetValue<int>();
        }
        await SqlAsync($"UPDATE catalog.products SET category_id=(SELECT id FROM catalog.categories WHERE name=N'Đồ uống') WHERE id IN ({Products["A"]},{Products["E"]},{Products["R1"]},{Products["R2"]}); UPDATE catalog.products SET category_id=(SELECT id FROM catalog.categories WHERE name=N'Thực phẩm') WHERE id IN ({Products["B"]},{Products["D"]});");
    }

    // Thực thi batch SQL chỉ trong container đã cấp riêng.
    public async Task SqlAsync(string sql)
    {
        await using var connection = new SqlConnection(ConnectionString);
        await connection.OpenAsync();
        await using (var options = new SqlCommand("SET QUOTED_IDENTIFIER ON;", connection)) await options.ExecuteNonQueryAsync();
        foreach (var batch in Regex.Split(sql, @"^\s*GO\s*(?:--.*)?$", RegexOptions.Multiline | RegexOptions.IgnoreCase).Where(s => !string.IsNullOrWhiteSpace(s)))
        { await using var command = new SqlCommand(batch, connection); command.CommandTimeout = 90; await command.ExecuteNonQueryAsync(); }
    }
    private async Task ScriptAsync(string path) => await SqlAsync(await File.ReadAllTextAsync(path));

    // Giữ chứng từ cũ để không xóa sổ; loại khỏi snapshot paid của từng case.
    public Task ResetAsync() => SqlAsync($"UPDATE sales.sales SET status='cancelled',cancelled_at=SYSUTCDATETIME(),cancelled_by={OwnerId},cancel_reason=N'Test reset' WHERE status<>'cancelled';");

    // Fixture report độc lập: expected viết tay trong test, không gọi code báo cáo để tạo expected.
    public async Task<Guid> LineAsync(string? product, long revenue, decimal? cost, string paidAt = "2026-11-29T10:00:00", Guid? saleId = null, string status = "paid", string method = "cash")
    {
        var id = saleId ?? Guid.NewGuid();
        var productSql = product is null ? "NULL" : Products[product].ToString(System.Globalization.CultureInfo.InvariantCulture);
        var unitSql = product is null ? "NULL" : $"(SELECT TOP(1) id FROM catalog.product_units WHERE product_id={productSql})";
        var costSql = cost?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "NULL";
        await SqlAsync($"""
            IF NOT EXISTS(SELECT 1 FROM sales.sales WHERE id='{id}')
              INSERT sales.sales(id,status,payment_method,location_id,total,created_by,created_at,paid_at,cancelled_by,cancelled_at,cancel_reason)
              VALUES('{id}','{status}','{method}',(SELECT TOP(1) id FROM catalog.locations),0,{OwnerId},'2026-11-28T10:00:00',{(status == "pending_payment" ? "NULL" : $"'{paidAt}'")},{(status == "cancelled" ? OwnerId.ToString(System.Globalization.CultureInfo.InvariantCulture) : "NULL")},{(status == "cancelled" ? "SYSUTCDATETIME()" : "NULL")},{(status == "cancelled" ? "N'Test fixture'" : "NULL")});
            INSERT sales.sale_lines(sale_id,line_no,product_id,unit_id,name_snapshot,qty,unit_price,line_total,base_qty,cost_total)
              VALUES('{id}',(SELECT COUNT(*)+1 FROM sales.sale_lines WHERE sale_id='{id}'),{productSql},{unitSql},N'fixture',1,{revenue},{revenue},{(product is null ? "NULL" : "1")},{costSql});
            UPDATE sales.sales SET total=total+{revenue} WHERE id='{id}';
            """);
        return id;
    }
    // Dữ liệu F1 đã khóa: tổng 61.000, vốn phần biết 33.000, lãi phần biết 8.000.
    public async Task F1Async()
    {
        await ResetAsync();
        await LineAsync("A", 20000, 12000); await LineAsync("A", 10000, 7000, method: "transfer");
        await LineAsync("B", 15000, null); await LineAsync(null, 5000, null);
        await LineAsync("C", 10000, 12000); await LineAsync("D", 0, 2000); await LineAsync("E", 1000, 0);
    }
    // HTTP dùng JWT thật, kiểm tra status/envelope trước khi đọc data.
    public async Task<JsonNode?> SendAsync(string path, HttpMethod? method = null, object? body = null, int status = 200, string? token = null)
    {
        using var request = new HttpRequestMessage(method ?? HttpMethod.Get, path);
        if ((token ?? OwnerToken).Length > 0) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token ?? OwnerToken);
        if (body is not null) request.Content = JsonContent.Create(body);
        using var response = await Client.SendAsync(request);
        var text = await response.Content.ReadAsStringAsync();
        Assert.True((int)response.StatusCode == status, $"{path}: expected {status}, actual {(int)response.StatusCode}: {text}");
        return JsonNode.Parse(text)?["dataResponse"];
    }
    // Dọn process và container kể cả khi test fail.
    public async Task DisposeAsync()
    {
        if (api is { HasExited: false }) { api.Kill(true); await api.WaitForExitAsync(); }
        api?.Dispose(); Client?.Dispose(); await database.DisposeAsync();
    }
    private static string FindRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !Directory.Exists(Path.Combine(dir.FullName, "database"))) dir = dir.Parent;
        return dir?.FullName ?? throw new DirectoryNotFoundException("Không tìm thấy repo root");
    }
}
