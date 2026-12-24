using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using FoMart.Api;
using FoMart.Application.Interfaces.UnitOfWork;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace FoMart.Tests;

// SignalR JSON over long polling against the disposable Kestrel host. No client library shared with the UI.
[Collection("ReportWebHosts")]
public sealed class RealtimeTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    private const string Hub = "/api/hubs/changes";
    private const string Negotiate = Hub + "/negotiate?negotiateVersion=1";

    [Theory]
    [InlineData("")]
    [InlineData("invalid")]
    public async Task A01_RejectAnonymousOrInvalid(string token) =>
        await db.SendAsync(Negotiate, HttpMethod.Post, new {}, 401, token);

    private async Task<HttpClient> Subscribe(string token)
    {
        var client = new HttpClient { BaseAddress = new Uri(db.ApiUrl), Timeout = TimeSpan.FromSeconds(5) };
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var negotiated = await client.PostAsync(Negotiate, null);
        negotiated.EnsureSuccessStatusCode();
        var key = (await negotiated.Content.ReadFromJsonAsync<JsonObject>())!["connectionToken"]!.GetValue<string>();
        var url = Hub + "?id=" + Uri.EscapeDataString(key);
        Assert.Empty(await client.GetStringAsync(url));
        using var sent = await client.PostAsync(url, new StringContent("{\"protocol\":\"json\",\"version\":1}\u001e"));
        sent.EnsureSuccessStatusCode();
        Assert.Equal("{}\u001e", await client.GetStringAsync(url));
        polls.Add(client, url);
        return client;
    }

    private readonly Dictionary<HttpClient,string> polls = [];

    private async Task Expect(HttpClient client, bool stock, bool sales)
    {
        var raw = await client.GetStringAsync(polls[client]);
        var frame = JsonNode.Parse(Assert.Single(raw.Split('\u001e', StringSplitOptions.RemoveEmptyEntries)))!;
        Assert.Equal("DataChanged", frame["target"]!.GetValue<string>());
        var flags = Assert.Single(frame["arguments"]!.AsArray())!.AsObject();
        Assert.Equal(2, flags.Count);
        Assert.Equal(stock, flags["stock"]!.GetValue<bool>());
        Assert.Equal(sales, flags["sales"]!.GetValue<bool>());
    }

    private async Task<(int Product, int Unit)> Create()
    {
        var p = await db.SendAsync("/api/products", HttpMethod.Post, new {
            name = "Milk " + Guid.NewGuid(), units = new[] { new { name="box", factor=1, salePrice=10000, isBase=true, isDefaultPurchase=true } }
        }, 201);
        return (p!["id"]!.GetValue<int>(), p["units"]![0]!["id"]!.GetValue<int>());
    }

    private async Task Receipt(int unitId, int locationId, int qty)
    {
        var draft = await db.SendAsync("/api/goods-receipts", HttpMethod.Post, new {
            locationId, lines = new[] { new { unitId, qty, unitPrice=8000 } }
        }, 201);
        await db.SendAsync($"/api/goods-receipts/{draft!["id"]}/complete", HttpMethod.Post, new { confirmExpiryWarning=true });
    }

    [Fact]
    public async Task A02_A05_PendingRaceReplenishmentAndCancel()
    {
        var (product, unitId) = await Create();
        await Receipt(unitId,1,3);
        await Receipt(unitId,2,12);
        using var staff = await Subscribe(db.StaffToken);
        using var owner = await Subscribe(db.OwnerToken);
        var id = Guid.CreateVersion7();
        var order = new { id, paymentMethod="transfer", lines=new[] { new {unitId,qty=8} } };
        await db.SendAsync("/api/sales",HttpMethod.Post,order,201);
        await Expect(staff,false,true);
        await Expect(owner,false,true);
        async Task<int> Pay(string token)
        {
            using var msg = new HttpRequestMessage(HttpMethod.Post,$"/api/sales/{id}/confirm-payment") { Content=JsonContent.Create(new {}) };
            msg.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
            using var res=await db.Client.SendAsync(msg);
            return (int)res.StatusCode;
        }
        var codes=await Task.WhenAll(Pay(db.StaffToken),Pay(db.OwnerToken));
        Assert.Contains(200, codes);
        Assert.Contains(409, codes);
        await Expect(staff,true,true);
        await Expect(owner,true,true);
        var p=await db.SendAsync($"/api/products/{product}");
        Assert.Equal(7,p!["stocks"]!.AsArray().Sum(s=>s!["qty"]!.GetValue<int>()));
        await db.SendAsync($"/api/sales/{id}/cancel",HttpMethod.Post,new {reason="Test"});
        await Expect(staff,true,true);
        await Expect(owner,true,true);
        await CloseAsync(staff);
        await CloseAsync(owner);
    }

    private async Task CloseAsync(HttpClient client) => (await client.DeleteAsync(polls[client])).Dispose();

    [Fact]
    public async Task A03_A04_StockOnlyAndNoReplayOrRejectedWrite()
    {
        var (_,unitId)=await Create();
        using var client=await Subscribe(db.StaffToken);
        await Receipt(unitId,2,12);
        await Expect(client,true,false);
        object Move(int qty) => new {requestId=Guid.NewGuid(),fromLocationId=2,toLocationId=1,lines=new[]{new{unitId,qty}}};
        var move=Move(4);
        await db.SendAsync("/api/transfers",HttpMethod.Post,move,201);
        await Expect(client,true,false);
        await db.SendAsync("/api/transfers",HttpMethod.Post,move);
        await db.SendAsync("/api/transfers",HttpMethod.Post,Move(99),409);
        await db.SqlAsync("CREATE TRIGGER inventory.fail_realtime ON inventory.stock_moves AFTER INSERT AS THROW 51008,'Test rollback',1;");
        try { await db.SendAsync("/api/transfers",HttpMethod.Post,Move(1),500); }
        finally { await db.SqlAsync("DROP TRIGGER inventory.fail_realtime"); }
        var id=Guid.CreateVersion7();
        await db.SendAsync("/api/sales",HttpMethod.Post,new {id,paymentMethod="transfer",lines=new[]{new{unitId,qty=1}}},201);
        await Expect(client,false,true);
        await db.SendAsync($"/api/sales/{id}/cancel",HttpMethod.Post,new {reason="Test"});
        await Expect(client,false,true);
        await CloseAsync(client);
    }

    private sealed class BrokenPublisher : IChangePublisher
    {
        public int Calls { get; private set; }
        public void Publish(bool stock, bool sales)
        {
            Calls++;
            throw new InvalidOperationException("Test dispatch failure after commit");
        }
    }

    [Fact]
    public async Task A06_FailedPublisherDoesNotFailCommittedTransfer()
    {
        var (product, unitId) = await Create();
        await Receipt(unitId, 2, 12);
        var broken = new BrokenPublisher();
        await using var app = new WebApplicationFactory<ChangeHub>().WithWebHostBuilder(builder =>
        {
            builder.UseContentRoot(Path.Combine(db.Root, "backend/FoMart.Api"));
            builder.UseEnvironment("Development");
            builder.UseSetting("ConnectionStrings:FoMart", db.ConnectionString);
            builder.UseSetting("Jwt:SigningKey", "FoMart-testcontainers-only-signing-key-at-least-32");
            builder.ConfigureTestServices(services => services.AddSingleton<IChangePublisher>(broken));
        });
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", db.OwnerToken);
        var move = new { requestId = Guid.NewGuid(), fromLocationId = 2, toLocationId = 1, lines = new[] { new { unitId, qty = 4 } } };
        using var first = await client.PostAsJsonAsync("/api/transfers", move);
        Assert.Equal(1, broken.Calls);
        Assert.Equal(System.Net.HttpStatusCode.Created, first.StatusCode);
        using var retry = await client.PostAsJsonAsync("/api/transfers", move);
        Assert.Equal(System.Net.HttpStatusCode.OK, retry.StatusCode);
        Assert.Equal(1, broken.Calls);
        var stocks = (await db.SendAsync($"/api/products/{product}"))!["stocks"]!.AsArray();
        Assert.Equal(8, stocks.Single(s => s!["locationId"]!.GetValue<int>() == 2)!["qty"]!.GetValue<int>());
    }

    [Fact]
    public async Task A07_PushDoesNotExtendIdleOrReachRevokedSession()
    {
        var login = (await db.SendAsync("/api/auth/login-pin", HttpMethod.Post,
            new { phone = "0900000002", pin = "1234" }, token: ""))!;
        var token = login["accessToken"]!.ToString();
        var before = (await db.SendAsync("/api/auth/session", token: token))!["idleExpiresAt"]!.ToString();
        var (_, unit) = await Create();
        using var cashier = await Subscribe(token);
        using var owner = await Subscribe(db.OwnerToken);
        await Receipt(unit, 2, 2);
        await Expect(cashier, true, false);
        await Expect(owner, true, false);
        Assert.Equal(before, (await db.SendAsync("/api/auth/session", token: token))!["idleExpiresAt"]!.ToString());
        using var timeout = new CancellationTokenSource();
        var outstanding = cashier.GetAsync(polls[cashier], timeout.Token);
        await db.SendAsync("/api/auth/logout", HttpMethod.Post, new { refreshToken = login["refreshToken"]!.ToString() }, token: token);
        await db.SendAsync(Negotiate, HttpMethod.Post, new {}, 401, token);
        await Receipt(unit, 2, 3);
        await Expect(owner, true, false);
        await timeout.CancelAsync();
        try
        {
            using var response = await outstanding;
            Assert.DoesNotContain("DataChanged", await response.Content.ReadAsStringAsync());
        }
        catch (OperationCanceledException) when (timeout.IsCancellationRequested) { }
        await CloseAsync(owner);
    }

    [Fact]
    public async Task A08_FiveUsersObserveSameStockAndSales()
    {
        var (product, unitId) = await Create();
        await Receipt(unitId, 1, 3);
        await Receipt(unitId, 2, 12);
        var tokens = new List<string> { db.OwnerToken, db.StaffToken };
        for (var i = 0; i < 3; i++)
        {
            var phone = $"090005500{i}";
            await db.SendAsync("/api/users", HttpMethod.Post, new { phone, name = $"Quầy {i}", pin = "1234", role = "staff" }, 201);
            var login = await db.SendAsync("/api/auth/login-pin", HttpMethod.Post, new { phone, pin = "1234" }, token: "");
            tokens.Add(login!["accessToken"]!.ToString());
        }
        var tills = new List<HttpClient>();
        try
        {
            foreach (var token in tokens) tills.Add(await Subscribe(token));
            foreach (var qty in new[] { 1, 2 })
            {
                await db.SendAsync("/api/sales", HttpMethod.Post, new { id = Guid.CreateVersion7(), lines = new[] { new { unitId, qty } } }, 201, tokens[qty]);
                await Task.WhenAll(tills.Select(till => Expect(till, true, true)));
            }
            for (var i = 0; i < 10; i++)
            {
                await db.SendAsync("/api/transfers", HttpMethod.Post, new { requestId = Guid.NewGuid(),
                    fromLocationId = 2, toLocationId = 1, lines = new[] { new { unitId, qty = 1 } } }, 201);
                await Task.WhenAll(tills.Select(till => Expect(till, true, false)));
            }
            foreach (var token in tokens)
            {
                var stocks = (await db.SendAsync($"/api/products/{product}", token: token))!["stocks"]!.AsArray();
                Assert.Equal(10, stocks.Single(s => s!["locationId"]!.GetValue<int>() == 1)!["qty"]!.GetValue<int>());
                Assert.Equal(2, stocks.Single(s => s!["locationId"]!.GetValue<int>() == 2)!["qty"]!.GetValue<int>());
            }
        }
        finally
        {
            foreach (var till in tills) { await CloseAsync(till); till.Dispose(); }
        }
    }
}
