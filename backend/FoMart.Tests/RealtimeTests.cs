using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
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
        Assert.Equal(new[]{200,409},codes.Order().ToArray());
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
        var id=Guid.CreateVersion7();
        await db.SendAsync("/api/sales",HttpMethod.Post,new {id,paymentMethod="transfer",lines=new[]{new{unitId,qty=1}}},201);
        await Expect(client,false,true);
        await db.SendAsync($"/api/sales/{id}/cancel",HttpMethod.Post,new {reason="Test"});
        await Expect(client,false,true);
        await CloseAsync(client);
    }
}
