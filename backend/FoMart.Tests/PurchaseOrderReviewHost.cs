using System.Text.Json;
using Xunit;

namespace FoMart.Tests;

// Opt-in, không tự mở browser. Chỉ công bố địa chỉ loopback và ID của fixture.
[Collection("ReportWebHosts")]
public sealed class PurchaseOrderReviewHost
{
    [ManualReviewFact, Trait("Category", "Manual")]
    public async Task ServePurchaseOrders()
    {
        var f = new PurchaseOrderFixture();
        try
        {
            await f.InitializeAsync();
            var tag = "PO-test-" + Guid.NewGuid().ToString("N");
            // Kestrel dùng giờ thực, tránh để dữ liệu F1 rơi ra ngoài kỳ 14 ngày.
            await f.Db.SqlAsync($"""
                UPDATE core.stores SET name=N'{tag}';
                UPDATE sales.sales SET paid_at=DATEADD(minute,-1,SYSUTCDATETIME()) WHERE status='paid';
                """);
            var folder = System.IO.Path.Combine(f.Db.Root, "TestResults");
            Directory.CreateDirectory(folder);
            var stop = System.IO.Path.Combine(folder,tag+".stop");
            var info = new { f.Db.ApiUrl, Store = tag, StopFile = stop, f.Orange, f.Tea, f.Noodles, f.Other, f.Binh, f.An };
            await File.WriteAllTextAsync(System.IO.Path.Combine(folder,"purchase-order-host.json"),JsonSerializer.Serialize(info));
            var deadline = DateTime.UtcNow.AddMinutes(30);
            while (!File.Exists(stop) && DateTime.UtcNow < deadline) await Task.Delay(1000);
        }
        finally { await f.DisposeAsync(); }
    }
}
