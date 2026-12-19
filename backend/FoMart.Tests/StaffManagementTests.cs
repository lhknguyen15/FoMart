using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

// UC-11, plan 8aa9340. Each write scenario owns a different staff ID.
[Collection("ReportWebHosts")]
public sealed class StaffManagementTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    private const string Users = "/api/users";
    private const string Login = "/api/auth/login-pin";
    private const string Refresh = "/api/auth/refresh";
    private static object Staff(string phone, string pin = "0042", string name = "An") => new { name, phone, pin, role = "staff" };
    private async Task<JsonNode> Create(string phone) =>
        (await db.SendAsync(Users, HttpMethod.Post, Staff(phone), 201))!;
    private async Task<JsonNode> SignIn(string phone) =>
        (await db.SendAsync(Login, HttpMethod.Post, new { phone, pin = "0042" }, token: ""))!;
    private async Task<JsonNode> Find(string phone) =>
        (await db.SendAsync(Users + "?includeInactive=true"))!.AsArray().Single(u => u!["phone"]!.ToString() == phone)!;
    private static string PathOf(JsonNode user) => Users + "/" + user["id"];
    private static string? Version(JsonNode user) => user["version"]?.ToString();
    private static object Change(JsonNode user, bool isActive) => new { name = "An", isActive, version = Version(user) };
    private static object Reset(JsonNode user) => new { pin = "000056", version = Version(user) };
    private async Task<(int Status, JsonNode Body)> Call(HttpMethod method, string path, object? body, string? token = null)
    {
        using var request = new HttpRequestMessage(method, path);
        if (token != "") request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token ?? db.OwnerToken);
        if (body != null) request.Content = JsonContent.Create(body);
        using var response = await db.Client.SendAsync(request);
        return ((int)response.StatusCode, JsonNode.Parse(await response.Content.ReadAsStringAsync())!);
    }

    private async Task<string> Scalar(string sql)
    {
        await using var connection = new SqlConnection(db.ConnectionString);
        await connection.OpenAsync();
        await using var cmd = new SqlCommand(sql, connection);
        return (await cmd.ExecuteScalarAsync())!.ToString()!;
    }

    [Fact]
    public async Task A01_A02_A06_A07_A08_A10_PermissionsAndHistory()
    {
        const string phone = "0901100001";
        var a = await Create(phone);
        var session = await SignIn(phone);
        a = await Find(phone);
        var path = PathOf(a);
        foreach (var token in new[] { "", db.StaffToken })
        {
            var status = token == "" ? 401 : 403;
            await db.SendAsync(Users, status: status, token: token);
            await db.SendAsync(Users, HttpMethod.Post, Staff("0901100077"), status, token);
            await db.SendAsync(path, HttpMethod.Put, Change(a, false), status, token);
            await db.SendAsync(path + "/pin", HttpMethod.Put, Reset(a), status, token);
        }
        await db.SendAsync(Users + "/2147483647", HttpMethod.Put, Change(a, false), 404);
        await db.SendAsync(Users + "/2147483647/pin", HttpMethod.Put, Reset(a), 404);
        await db.SendAsync(Users + "/" + db.OwnerId, HttpMethod.Put, Change(a, false), 409);
        var sale = await db.LineAsync("A", 37000, 1000);
        await db.SqlAsync($"UPDATE sales.sales SET created_by={a["id"]} WHERE id='{sale}'");
        var renamed = (await db.SendAsync(path, HttpMethod.Put, new { name = "An Mai", isActive = true,
            version = Version(a), role = "owner", phone = "0911100000" }))!;
        Assert.Equal("staff", renamed["role"]!.ToString());
        Assert.Equal(phone, renamed["phone"]!.ToString());
        Assert.Equal("An Mai", renamed["name"]!.ToString());
        var report = (await db.SendAsync("/api/reports/revenue?from=2026-11-29&to=2026-11-30"))!;
        var employee = report["employees"]!.AsArray().Single(e => e!["userId"]!.ToString() == a["id"]!.ToString())!;
        Assert.Equal("An Mai", employee["userName"]!.ToString());
        Assert.Equal(37000, employee["totals"]!["revenue"]!.GetValue<int>());
        await db.SendAsync("/api/sales", token: session["accessToken"]!.ToString());
        var locked = (await db.SendAsync(path, HttpMethod.Put, Change(renamed, false)))!;
        Assert.False(locked["isActive"]!.GetValue<bool>());
        Assert.DoesNotContain((await db.SendAsync(Users))!.AsArray(), u => u!["phone"]!.ToString() == phone);
        var all = (await db.SendAsync(Users + "?includeInactive=true"))!;
        Assert.Contains(phone, all.ToString());
        foreach (var field in new[] { "pin", "password", "passwordHash", "pinHash", "accessToken", "refreshToken" })
            Assert.All(all.AsArray(), u => Assert.False(u!.AsObject().ContainsKey(field)));
        Assert.Equal("37000", await Scalar($"SELECT CAST(total AS int) FROM sales.sales WHERE id='{sale}' AND created_by={a["id"]}"));
        var messages = new List<string>();
        foreach (var input in new[] { new { phone, pin = "0042" }, new { phone, pin = "8888" }, new { phone = "0901199999", pin = "0042" } })
        {
            var result = await Call(HttpMethod.Post, Login, input, "");
            Assert.Equal(401, result.Status);
            messages.Add(result.Body["message"]!.ToString());
        }
        Assert.Single(messages.Distinct());
        await db.SendAsync("/api/auth/me", token: db.StaffToken);
        await db.SendAsync(path, HttpMethod.Put, Change(locked, true));
        await Denied(session);
        await SignIn(phone);
    }

    [Fact]
    public async Task A03_A04_A05_CredentialsAndUniqueness()
    {
        var d = (await db.SendAsync(Users, HttpMethod.Post, Staff("0901100004", "001234", " Đào "), 201))!;
        Assert.Equal("Đào", d["name"]!.ToString());
        Assert.True(d["hasPin"]!.GetValue<bool>());
        Assert.False(d["hasPassword"]!.GetValue<bool>());
        Assert.NotEqual("001234", await Scalar($"SELECT pin_hash FROM auth.users WHERE id={d["id"]}"));
        await db.SendAsync(Login, HttpMethod.Post, new { phone = "0901100004", pin = "001234" }, token: "");
        await db.SendAsync(Login, HttpMethod.Post, new { phone = "0901100004", pin = "1234" }, 401, "");
        const string p = "0901100010";
        foreach (var body in new object[] { new { name = "An", phone = p, role = "staff" }, Staff(p, ""), Staff(p, "123"),
            Staff(p, "1234567"), Staff(p, "00a2"), Staff(p, "00 2"), Staff(p, name: " "), Staff(p, name: new string('a', 101)),
            Staff("1234567"), Staff("1234567890123456") })
            await db.SendAsync(Users, HttpMethod.Post, body, 400);
        await db.SendAsync(Users, HttpMethod.Post, Staff("12345678", "12345", "A"), 201);
        await db.SendAsync(Users, HttpMethod.Post, Staff("123456789012345", "123456", new string('a', 100)), 201);
        var locked = await Create("0901100002");
        await db.SendAsync(PathOf(locked), HttpMethod.Put, Change(locked, false));
        foreach (var phone in new[] { "0900000001", "0901100002", "0901100004" })
            await db.SendAsync(Users, HttpMethod.Post, Staff(phone), 409);
        var both = await Task.WhenAll(Call(HttpMethod.Post, Users, Staff(p)), Call(HttpMethod.Post, Users, Staff(p)));
        Assert.Equal<int>([201, 409], both.Select(r => r.Status).Order());
        Assert.Equal("1", await Scalar($"SELECT COUNT(*) FROM auth.users WHERE phone='{p}'"));
    }

    private async Task Denied(JsonNode session)
    {
        foreach (var url in new[] { "/api/auth/me", "/api/sales" })
            await db.SendAsync(url, status: 401, token: session["accessToken"]!.ToString());
        await db.SendAsync(Refresh, HttpMethod.Post, new { refreshToken = session["refreshToken"]!.ToString() }, 401, "");
    }

    [Theory]
    [InlineData(true, "0901100021")]
    [InlineData(false, "0901100022")]
    public async Task A09_A11_A14_TwoDevicesAndRefreshRace(bool reset, string phone)
    {
        await Create(phone);
        var one = await SignIn(phone);
        var two = await SignIn(phone);
        var a = await Find(phone);
        await db.SendAsync("/api/sales", token: one["accessToken"]!.ToString());
        await db.SendAsync(PathOf(a) + "/pin", HttpMethod.Put, new { pin = "123", version = Version(a) }, 400);
        await db.SendAsync("/api/auth/me", token: two["accessToken"]!.ToString());
        var refresh = Call(HttpMethod.Post, Refresh, new { refreshToken = one["refreshToken"]!.ToString() }, "");
        await db.SendAsync(PathOf(a) + (reset ? "/pin" : ""), HttpMethod.Put, reset ? Reset(a) : Change(a, false));
        var result = await refresh;
        Assert.True(result.Status is 200 or 401);
        Assert.Equal("0", await Scalar($"SELECT COUNT(*) FROM auth.refresh_tokens WHERE user_id={a["id"]} AND revoked_at IS NULL"));
        await Denied(two);
        await Denied(one);
        if (result.Status == 200) await Denied(result.Body["dataResponse"]!);
        if (reset)
        {
            await db.SendAsync(Login, HttpMethod.Post, new { phone, pin = "0042" }, 401, "");
            await db.SendAsync(Login, HttpMethod.Post, new { phone, pin = "000056" }, token: "");
        }
    }

    [Fact]
    public async Task A12_RejectStaleOrMissingVersion()
    {
        var a = await Create("0901100031");
        Assert.False(string.IsNullOrEmpty(Version(a)));
        var path = PathOf(a);
        await db.SendAsync(path, HttpMethod.Put, new { name = "New", isActive = false }, 409);
        await db.SendAsync(path + "/pin", HttpMethod.Put, new { pin = "1234" }, 409);
        var results = await Task.WhenAll(Call(HttpMethod.Put, path, Change(a, false)), Call(HttpMethod.Put, path, Change(a, false)));
        Assert.Equal<int>([200, 409], results.Select(r => r.Status).Order());
        await db.SendAsync(path, HttpMethod.Put, Change(a, true), 409);
        await db.SendAsync(path + "/pin", HttpMethod.Put, Reset(a), 409);
        var b = await Find("0901100031");
        Assert.False(b["isActive"]!.GetValue<bool>());
        await db.SendAsync(path + "/pin", HttpMethod.Put, Reset(b), 409);
    }

    [Theory]
    [InlineData(true, "0901100041")]
    [InlineData(false, "0901100042")]
    public async Task A13_RollbackIfRevocationFails(bool reset, string phone)
    {
        await Create(phone);
        var session = await SignIn(phone);
        var a = await Find(phone);
        await db.SqlAsync($"CREATE TRIGGER auth.fail_revoke ON auth.refresh_tokens AFTER UPDATE AS BEGIN IF EXISTS(SELECT 1 FROM inserted WHERE user_id={a["id"]}) THROW 51001,'test failure',1; END");
        try
        {
            await db.SendAsync(PathOf(a) + (reset ? "/pin" : ""), HttpMethod.Put, reset ? Reset(a) : Change(a, false), 500);
        }
        finally { await db.SqlAsync("DROP TRIGGER auth.fail_revoke"); }
        Assert.True((await Find(phone))["isActive"]!.GetValue<bool>());
        await db.SendAsync("/api/auth/me", token: session["accessToken"]!.ToString());
        await db.SendAsync(Refresh, HttpMethod.Post, new { refreshToken = session["refreshToken"]!.ToString() }, token: "");
        await SignIn(phone);
    }
}
