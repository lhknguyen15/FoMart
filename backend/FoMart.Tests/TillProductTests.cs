using Xunit;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
public sealed class TillProductTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    [Fact]
    public async Task QuickReceiptKeepsSupplierOwnerOnlyAndRequiresPriceBeforeCompletion()
    {
        var supplier = await db.SendAsync("/api/suppliers", HttpMethod.Post, new { name = "Receipt " + Guid.NewGuid() }, 201);
        var supplierId = supplier!["id"]!.GetValue<int>();
        var unit = new { name = "Chai", factor = 1, barcode = "8931234567895", salePrice = 15000, isBase = true };
        var body = new { name = "Nước", defaultSupplierId = supplierId, units = new[] { unit } };
        const string path = "/api/products/quick";
        await db.SendAsync(path, HttpMethod.Post, body, 400, db.StaffToken);
        var ownerProduct = await db.SendAsync(path, HttpMethod.Post, body, 201);
        Assert.Equal(supplierId, ownerProduct!["defaultSupplierId"]!.GetValue<int>());
        Assert.Equal("incomplete", ownerProduct["status"]!.ToString());
        var product = await db.SendAsync(path, HttpMethod.Post,
            new { name = "Trà", units = new[] { unit with { barcode = "8931234567896" } } }, 201, db.StaffToken);
        var unitId = product!["units"]![0]!["id"]!.GetValue<int>();
        var receipt = await db.SendAsync("/api/goods-receipts", HttpMethod.Post,
            new { supplierId, locationId = 1, lines = new[] { new { unitId, qty = 2 } } }, 201, db.StaffToken);
        Assert.Equal(1, receipt!["missingPriceLines"]!.GetValue<int>());
        await db.SendAsync($"/api/goods-receipts/{receipt["id"]}/complete", HttpMethod.Post, new { }, 409);
    }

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
