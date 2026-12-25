using Xunit;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
public sealed class QuickButtonTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    [Fact]
    public async Task OwnerCanReorderAndClearWithoutLosingConcurrentChanges()
    {
        const string path = "/api/products/quick-buttons";
        var old = (await db.SendAsync(path))!.AsArray().Select(x => x!["id"]!.GetValue<int>()).ToArray();
        int[] ids = [db.Products["A"], db.Products["E"]];
        var update = new { expected = old, ids };
        await db.SendAsync(path, HttpMethod.Put, update, 403, db.StaffToken);
        await db.SendAsync(path, HttpMethod.Put, new { expected = old, ids = new[] { ids[0], ids[0] } }, 400);
        await db.SendAsync(path, HttpMethod.Put, new { expected = old, ids = new[] { int.MaxValue } }, 409);
        await db.SendAsync(path, HttpMethod.Put, update);
        await db.SendAsync(path, HttpMethod.Put, update, 409);
        Array.Reverse(ids);
        var saved = await db.SendAsync(path, HttpMethod.Put, new { expected = ids.Reverse().ToArray(), ids });
        Assert.Equal(ids, saved!.AsArray().Select(x => x!["id"]!.GetValue<int>()).ToArray());
        var catalog = await db.SendAsync("/api/sales/offline-catalog", token: db.StaffToken);
        var buttons = catalog!["items"]!.AsArray().Where(x => x!["quickButtonOrder"] != null)
            .OrderBy(x => x!["quickButtonOrder"]!.GetValue<int>()).Select(x => x!["productId"]!.GetValue<int>()).ToArray();
        Assert.Equal(ids, buttons);
        Assert.Empty((await db.SendAsync(path, HttpMethod.Put, new { expected = ids, ids = Array.Empty<int>() }))!.AsArray());
    }
}
