using Xunit;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
public sealed class SaleSellerTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    [Fact]
    public async Task SellerFilterOnlyExposesIdAndNameAndSelectsTheRightReceipts()
    {
        const string path = "/api/sales/sellers";
        await db.SendAsync(path, status: 401, token: "");
        var sale = await db.SendAsync("/api/sales", HttpMethod.Post, new {
            id = Guid.CreateVersion7(), paymentMethod = "cash",
            lines = new[] { new { name = "Bag", qty = 1, unitPrice = 2000 } }
        }, 201, db.StaffToken);
        var seller = sale!["createdBy"]!.GetValue<int>();
        var people = (await db.SendAsync(path, token: db.StaffToken))!.AsArray();
        var option = people.Single(p => p!["id"]!.GetValue<int>() == seller)!.AsObject();
        Assert.Equal(2, option.Count);
        Assert.Equal(sale["createdByName"]!.ToString(), option["name"]!.ToString());
        var filter = "/api/sales?paymentMethod=cash&keyword=" + sale["code"]!.GetValue<string>() + "&createdBy=";
        var found = await db.SendAsync(filter + seller, token: db.StaffToken);
        Assert.Equal(1, found!["totalCount"]!.GetValue<int>());
        var other = await db.SendAsync(filter + db.OwnerId);
        Assert.Equal(0, other!["totalCount"]!.GetValue<int>());
    }
}
