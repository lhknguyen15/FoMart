using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Xunit;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
public sealed class ShiftTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    private const string Root = "/api/shifts";
    private Task<JsonNode?> Open(Guid id, int status = 201) =>
        db.SendAsync(Root, HttpMethod.Post, new { id }, status, db.StaffToken);

    [Fact]
    public async Task A02_A07_TwoRegistersOpenAndCloseOnce()
    {
        async Task<int> Submit(string url, object body)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(body) };
            request.Headers.Authorization = new("Bearer", db.StaffToken);
            using var response = await db.Client.SendAsync(request);
            return (int)response.StatusCode;
        }
        var ids = new[] { Guid.NewGuid(), Guid.NewGuid() };
        var statuses = await Task.WhenAll(ids.Select(id => Submit(Root, new { id })));
        Assert.Equal(201, statuses.Min());
        Assert.Equal(409, statuses.Max());
        var active = await db.SendAsync(Root + "?active=true", token: db.StaffToken);
        var row = Assert.Single(active!["items"]!.AsArray());
        var path = Root + "/" + ids[Array.IndexOf(statuses, 201)] + "/close";
        var close = new { closeId = Guid.NewGuid(), version = row!["version"]!.ToString() };
        Assert.All(await Task.WhenAll(Submit(path, close), Submit(path, close)), code => Assert.Equal(200, code));
        await db.SendAsync(path, HttpMethod.Post, close with { closeId = Guid.NewGuid() }, 409, db.StaffToken);
    }

    [Fact]
    public async Task A01_A02_A05_A07_OwnershipRetryAndStaleClose()
    {
        await db.SendAsync(Root, status: 401, token: "");
        await db.SendAsync(Root + "?all=true", status: 403, token: db.StaffToken);
        var id = Guid.NewGuid();
        var path = Root + "/" + id;
        var outside = Root + "/outside?date=" + DateTime.UtcNow.AddHours(7).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        await db.SendAsync(outside, status: 403, token: db.StaffToken);
        var baseline = (await db.SendAsync(outside))!["total"]!.GetValue<long>();
        await db.SendAsync("/api/sales", HttpMethod.Post, new { id = Guid.CreateVersion7(),
            lines = new[] { new { name = "Tea", qty = 1, unitPrice = 10000 } } }, 201, db.StaffToken);
        var start = await Open(id);
        await Open(id, 200);
        await Open(Guid.NewGuid(), 409);
        var closeId = Guid.NewGuid();
        var old = new { closeId, version = start!["version"]!.ToString() };
        var saleId = Guid.CreateVersion7();
        var body = new { id = saleId, shiftId = id, lines = new[] { new { name = "Bag", qty = 1, unitPrice = 80000 } } };
        await db.SendAsync("/api/sales", HttpMethod.Post, body, 409);
        await db.SendAsync("/api/sales", HttpMethod.Post, body, 201, db.StaffToken);
        await db.SendAsync(path + "/close", HttpMethod.Post, old, 409, db.StaffToken);
        Assert.Equal(baseline + 10000, (await db.SendAsync(outside))!["total"]!.GetValue<long>());
        var detail = await db.SendAsync(path);
        Assert.Equal(80000, detail!["current"]!["cash"]!.GetValue<int>());
        var close = new { closeId, version = detail["version"]!.ToString() };
        await db.SendAsync(path + "/close", HttpMethod.Post, close, 400);
        var final = new { close.closeId, close.version, reason = "Bàn giao hộ" };
        await db.SendAsync(path + "/close", HttpMethod.Post, final);
        await db.SendAsync(path + "/close", HttpMethod.Post, final);
        await db.SendAsync("/api/sales", HttpMethod.Post, body, 200, db.StaffToken);
        await db.SendAsync("/api/sales", HttpMethod.Post, body with { id = Guid.CreateVersion7() }, 409, db.StaffToken);
        var owner = Guid.NewGuid();
        var mine = await db.SendAsync(Root, HttpMethod.Post, new { id = owner }, 201);
        await db.SendAsync(Root + "/" + owner, status: 403, token: db.StaffToken);
        var empty = new { closeId = Guid.NewGuid(), version = mine!["version"]!.ToString() };
        await db.SendAsync(Root + "/" + owner + "/close", HttpMethod.Post, empty, 403, db.StaffToken);
        await db.SendAsync(Root + "/" + owner + "/close", HttpMethod.Post, empty);
    }

    [Fact]
    public async Task A04_A06_A08_LatePaymentCancellationAndOfflineReplayPreserveHandover()
    {
        var id = Guid.NewGuid();
        var path = Root + "/" + id;
        await Open(id);
        var soldAt = DateTime.UtcNow;
        async Task<Guid> Sell(int price, string method)
        {
            var key = Guid.CreateVersion7();
            await db.SendAsync("/api/sales", HttpMethod.Post, new { id = key, shiftId = id, paymentMethod = method,
                lines = new[] { new { name = "Tea", qty = 1, unitPrice = price } } }, 201, db.StaffToken);
            return key;
        }
        await Sell(80000, "cash");
        await Sell(0, "cash");
        var paid = await Sell(120000, "transfer");
        await db.SendAsync($"/api/sales/{paid}/confirm-payment", HttpMethod.Post, new { });
        var pending = await Sell(50000, "transfer");
        var cancelled = await Sell(20000, "cash");
        var before = await db.SendAsync(path);
        var close = new { closeId = Guid.NewGuid(), version = before!["version"]!.ToString() };
        await db.SendAsync(path + "/close", HttpMethod.Post, close, 200, db.StaffToken);
        await db.SendAsync($"/api/sales/{pending}/confirm-payment", HttpMethod.Post, new { });
        await db.SendAsync($"/api/sales/{cancelled}/cancel", HttpMethod.Post, new { reason = "Duplicate" });
        var offline = new { id = Guid.CreateVersion7(), shiftId = id, locationId = 1, createdAt = soldAt,
            lines = new[] { new { name = "Milk", qty = 1, unitPrice = 30000 } } };
        await db.SendAsync("/api/sales/offline", HttpMethod.Post, offline with { createdAt = soldAt.AddDays(-1) }, 409, db.StaffToken);
        await db.SendAsync("/api/sales/offline", HttpMethod.Post, offline, 201, db.StaffToken);
        await db.SendAsync("/api/sales/offline", HttpMethod.Post, offline, 200, db.StaffToken);
        var report = await db.SendAsync(path, token: db.StaffToken);
        Assert.Equal(220000, report!["handover"]!["total"]!.GetValue<int>());
        Assert.Equal(4, report["handover"]!["paidCount"]!.GetValue<int>());
        Assert.Equal(1, report["handover"]!["pendingCount"]!.GetValue<int>());
        Assert.Equal(280000, report["current"]!["total"]!.GetValue<int>());
        Assert.Equal(110000, report["current"]!["cash"]!.GetValue<int>());
        Assert.Equal(170000, report["current"]!["transfer"]!.GetValue<int>());
        Assert.Equal(3, report["changes"]!.AsArray().Count);
    }
}
