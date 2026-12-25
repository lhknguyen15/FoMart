using Xunit;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
public sealed class TillProductTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    [Fact]
    public async Task StaffCreatesOneIncompleteUnitAndOnlyOwnerCanApproveItsCurrentPrice()
    {
        const string path = "/api/products/quick";
        var unit = new { name = "Chai", factor = 1, barcode = "8931234567894", salePrice = 15000, isBase = true };
        var body = new { name = "Nước", units = new[] { unit } };
        await db.SendAsync("/api/products", HttpMethod.Post, body, 403, db.StaffToken);
        await db.SendAsync(path, HttpMethod.Post, new { body.name, units = new[] { unit, unit } }, 400, db.StaffToken);
        await db.SendAsync(path, HttpMethod.Post, new { body.name, body.units, minStock = 1 }, 400, db.StaffToken);
        var product = await db.SendAsync(path, HttpMethod.Post, body, 201, db.StaffToken);
        Assert.Equal("incomplete", product!["status"]!.ToString());
        await db.SendAsync(path, HttpMethod.Post, body, 409, db.StaffToken);
        var id = product["id"]!.GetValue<int>();
        var unitId = product["units"]![0]!["id"]!.GetValue<int>();
        var approve = $"/api/products/{id}/approve-price";
        var price = new { unitId, salePrice = 15000 };
        await db.SendAsync(approve, HttpMethod.Post, price, 403, db.StaffToken);
        await db.SendAsync(approve, HttpMethod.Post, new { unitId, salePrice = 14000 }, 409);
        var result = await db.SendAsync(approve, HttpMethod.Post, price);
        Assert.Equal("active", result!["status"]!.ToString());
        await db.SendAsync(approve, HttpMethod.Post, price, 409);
    }
}
