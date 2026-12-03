using System.Text.Json;
using Xunit;

namespace FoMart.Tests;

// Host thủ công cho CUA, không tự động điều khiển browser và không tính là acceptance test.
public sealed class ManualReviewFactAttribute : FactAttribute
{
    public ManualReviewFactAttribute()
    {
        if (Environment.GetEnvironmentVariable("FOMART_MANUAL_REVIEW") != "1") Skip = "Chỉ bật khi review CUA thủ công, không phải test nghiệm thu.";
    }
}
public sealed class GrossProfitReviewHost
{
    [ManualReviewFact, Trait("Category", "Manual")]
    public async Task ServeIsolatedFixture()
    {
        var fixture = new GrossProfitFixture();
        try
        {
            await fixture.InitializeAsync();
            if (Environment.GetEnvironmentVariable("FOMART_REVIEW_MODULE") == "best-sellers")
                await new BestSellersTests(fixture).SeedReviewAsync();
            else await fixture.F1Async();
            var folder = Path.Combine(fixture.Root, "TestResults"); Directory.CreateDirectory(folder);
            var stop = Path.Combine(folder, "stop-review-" + Guid.NewGuid().ToString("N"));
            await File.WriteAllTextAsync(Path.Combine(folder, "review-host.json"), JsonSerializer.Serialize(new { fixture.ApiUrl, StopFile = stop }));
            var deadline = DateTime.UtcNow.AddMinutes(20);
            while (!File.Exists(stop) && DateTime.UtcNow < deadline) await Task.Delay(1000);
        }
        finally { await fixture.DisposeAsync(); }
    }
}
