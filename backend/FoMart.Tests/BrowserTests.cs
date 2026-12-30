using System.Diagnostics;
using System.Xml.Linq;
using Xunit;

namespace FoMart.Tests;

public sealed class BrowserFactAttribute : FactAttribute
{
    public BrowserFactAttribute()
    {
        if (Environment.GetEnvironmentVariable("FOMART_BROWSER") != "1")
            Skip = "Run npm run test:e2e from frontend to start Chromium and disposable SQL Server.";
    }
}

public sealed class BrowserTests
{
    [BrowserFact, Trait("Category", "Browser")]
    public Task RunPlaywright() => RunAsync(null);

    [BrowserFact, Trait("Category", "Browser")]
    public Task StoreBrowser() => RunAsync(new SettingsFixture());

    [MultiTillLoadTests.LoadFact, Trait("Category", "Manual")]
    public Task MeasureTillBrowser() => RunAsync(null, measure: true);

    private static async Task RunAsync(SettingsFixture? settings, bool measure = false)
    {
        var db = settings?.Db ?? new GrossProfitFixture();
        try
        {
            if (settings is null)
            {
                await db.InitializeAsync();
                if (measure) await MultiTillLoadTests.SeedCatalogAsync(db);
                else await db.F1Async();
            }
            else await settings.InitializeAsync();
            var store = "E2E-" + Guid.NewGuid().ToString("N");
            await db.SqlAsync($"UPDATE core.stores SET name=N'{store}';");
            var start = new ProcessStartInfo("node")
            {
                WorkingDirectory = Path.Combine(db.Root, "frontend"),
                UseShellExecute = false,
                CreateNoWindow = true
            };
            start.ArgumentList.Add("node_modules/@playwright/test/cli.js");
            start.ArgumentList.Add("test");
            start.Environment.Remove("FOMART_PO_REVIEW");
            start.Environment["FOMART_TEST_API_URL"] = db.ApiUrl;
            start.Environment["FOMART_E2E_STORE"] = store;
            start.Environment["FOMART_TEST_OWNER_TOKEN"] = db.OwnerToken;
            start.Environment["FOMART_SETTINGS_ONLY"] = settings is null ? "0" : "1";
            start.Environment["FOMART_TILL_TIMING"] = measure ? "1" : "0";
            if (settings is not null)
            {
                start.Environment["FOMART_PENDING_ID"] = settings.Pending.ToString();
                start.Environment["FOMART_RECEIPT_ID"] = settings.Receipt.ToString(System.Globalization.CultureInfo.InvariantCulture);
            }
            var report = Path.Combine(start.WorkingDirectory, settings is null ? "test-results" : "settings-results", "browser.xml");
            var started = DateTime.UtcNow;
            using var runner = Process.Start(start) ?? throw new InvalidOperationException("Cannot start Playwright");
            using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(10));
            try { await runner.WaitForExitAsync(timeout.Token); }
            finally
            {
                if (!runner.HasExited) { runner.Kill(true); await runner.WaitForExitAsync(); }
            }
            Assert.Equal(0, runner.ExitCode);
            Assert.True(File.GetLastWriteTimeUtc(report) >= started, "Missing current Playwright report");
            var results = XDocument.Load(report).Root!;
            Assert.Equal("0", (string?)results.Attribute("skipped"));
            if (measure)
            {
                Assert.Equal(2, results.Descendants("testcase").Count());
                Assert.Empty((await db.SendAsync("/api/stock/ledger-check"))!.AsArray());
                return;
            }
            var prefix = settings is null ? "E2E-01 " : "Store-E06 ";
            Assert.Equal(5, results.Descendants("testcase").Count(test =>
                ((string?)test.Attribute("name"))?.StartsWith(prefix, StringComparison.Ordinal) == true));
        }
        finally { await db.DisposeAsync(); }
    }
}
