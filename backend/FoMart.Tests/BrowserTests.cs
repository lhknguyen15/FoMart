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
    public async Task RunPlaywright()
    {
        var db = new GrossProfitFixture();
        try
        {
            await db.InitializeAsync();
            await db.F1Async();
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
            var report = Path.Combine(start.WorkingDirectory, "test-results", "browser.xml");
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
            Assert.Equal(5, results.Descendants("testcase").Count(test =>
                ((string?)test.Attribute("name"))?.StartsWith("E2E-01 ", StringComparison.Ordinal) == true));
        }
        finally { await db.DisposeAsync(); }
    }
}
