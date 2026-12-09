using System.Text.Json;
using Xunit;

namespace FoMart.Tests;

// Chỉ phục vụ CUA thủ công trên database test riêng, không điều khiển browser.
[Collection("ReportWebHosts")]
public sealed class InventoryValueReviewHost
{
    [ManualReviewFact, Trait("Category", "Manual")]
    public async Task ServeInventoryValue()
    {
        var fixture = new InventoryValueFixture();
        try
        {
            await fixture.InitializeAsync();
            await fixture.F1();
            var folder = Path.Combine(fixture.Data.Root, "TestResults"); Directory.CreateDirectory(folder);
            var stop = Path.Combine(folder, "stop-inventory-review-" + Guid.NewGuid().ToString("N"));
            await File.WriteAllTextAsync(Path.Combine(folder, "inventory-review-host.json"), JsonSerializer.Serialize(new { fixture.Data.ApiUrl, StopFile = stop }));
            var deadline = DateTime.UtcNow.AddMinutes(20);
            while (!File.Exists(stop) && DateTime.UtcNow < deadline) await Task.Delay(1000);
        }
        finally { await fixture.DisposeAsync(); }
    }
}
