using System.Text.Json;
using Xunit;

namespace FoMart.Tests;

// Chỉ host/API fixture riêng phục vụ CUA; không tự điều khiển trình duyệt.
[Collection("ReportWebHosts")]
public sealed class RecordingRateReviewHost
{
    [ManualReviewFact,Trait("Category","Manual")]
    public async Task ServeRecordingRate()
    {
        var f=new RecordingRateFixture();
        try
        {
            await f.InitializeAsync();await f.F1();
            var folder=Path.Combine(f.Data.Root,"TestResults");Directory.CreateDirectory(folder);
            var action=Path.Combine(folder,"recording-rate-review-action.txt");
            await File.WriteAllTextAsync(action,"");
            var stop=Path.Combine(folder,"stop-recording-rate-review-"+Guid.NewGuid().ToString("N"));
            await File.WriteAllTextAsync(Path.Combine(folder,"recording-rate-review-host.json"),JsonSerializer.Serialize(new{f.Data.ApiUrl,StopFile=stop,ActionFile=action}));
            var deadline=DateTime.UtcNow.AddMinutes(30);Guid sale=Guid.Empty;string? previous=null;
            while(!File.Exists(stop)&&DateTime.UtcNow<deadline)
            {
                var next=File.Exists(action)?(await File.ReadAllTextAsync(action)).Trim():"";
                if(next.Length>0 && next!=previous)
                {
                    switch(next)
                    {
                        case "complete":await f.Complete();break;
                        case "reprice":await f.Data.SqlAsync($"UPDATE catalog.product_units SET sale_price=2500 WHERE product_id={f.Products["A"]} AND is_base=1;");break;
                        case "e2e-start":
                            await f.Reset();await f.Product("E2E",100);await f.Seed.Stock("E2E",3,10);sale=Guid.CreateVersion7();
                            await f.Data.SendAsync("/api/sales",HttpMethod.Post,new{id=sale,paymentMethod="cash",locationId=1,lines=new[]{new{productId=f.Products["E2E"],unitId=f.Seed.Seed.Seed.Units["E2E"],qty=1}}},201);
                            await f.Data.SqlAsync($"UPDATE sales.sales SET paid_at='2026-12-01T01:00:00' WHERE id='{sale}';");break;
                        case "e2e-count":await f.Seed.ApiCount("E2E",1,"unrecorded_sale");break;
                        case "e2e-reprice":await f.Data.SqlAsync($"UPDATE catalog.product_units SET sale_price=200 WHERE product_id={f.Products["E2E"]} AND is_base=1;");break;
                        case "e2e-cancel":await f.Data.SendAsync($"/api/sales/{sale}/cancel",HttpMethod.Post,new{reason="CUA test"});break;
                        default:throw new InvalidOperationException("Lệnh review không hợp lệ.");
                    }
                    previous=next;
                    var report=await f.Report("?from=2026-12-01&to=2026-12-09");
                    var ledger=await f.Data.SendAsync("/api/stock/ledger-check");Assert.Empty(ledger!.AsArray());
                    await File.WriteAllTextAsync(Path.Combine(folder,"recording-rate-review-result.json"),JsonSerializer.Serialize(new{Action=next,Report=report,LedgerRows=ledger.AsArray().Count}));
                }
                await Task.Delay(1000);
            }
        }
        finally{await f.DisposeAsync();}
    }
}
