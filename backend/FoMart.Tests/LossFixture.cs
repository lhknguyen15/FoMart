using System.Globalization;
using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

// Oracle khóa 078bba6; database/container riêng, mọi lượng tồn đi qua chứng từ và moves.
public sealed class LossFixture : IAsyncLifetime
{
    public InventoryValueFixture Seed { get; } = new();
    public GrossProfitFixture Data => Seed.Data;
    public Dictionary<string,int> Products => Seed.Products;
    public Dictionary<string,int> Units => Seed.Seed.Units;
    public Task InitializeAsync() => Seed.InitializeAsync();
    public Task DisposeAsync() => Seed.DisposeAsync();
    public Task<JsonNode> Report(string query="?from=2026-12-01&to=2026-12-09",int status=200,string? token=null) => Seed.Seed.Report(query,status,token,"/api/reports/loss");
    public async Task Reset()
    {
        await Seed.Reset();
        await Data.SqlAsync("UPDATE inventory.stock_counts SET approved_at='2020-01-01' WHERE status='approved'; UPDATE inventory.disposals SET decided_at='2020-01-01' WHERE status='approved';");
    }
    public Task Product(string key) => Seed.Product(key);
    // API chứng từ dùng giờ hệ thống; pin dữ liệu fixture trước T của report test, không đổi OS/production.
    public Task PinDisposalApproval(string key) => Data.SqlAsync($"UPDATE d SET decided_at='2026-12-09T01:00:00' FROM inventory.disposals d WHERE d.status='approved' AND EXISTS(SELECT 1 FROM inventory.disposal_lines l WHERE l.disposal_id=d.id AND l.product_id={Products[key]});");
    public Task Stock(string key,int qty,decimal? cost=1,int location=1) => Data.SqlAsync(Seed.StockSql(key,qty,cost,location).Replace("SYSUTCDATETIME()","CAST('2020-01-01' AS DATETIME2)",StringComparison.Ordinal));
    public async Task<long> Scalar(string sql)
    {
        await using var c=new SqlConnection(Data.ConnectionString);await c.OpenAsync();
        await using var command=new SqlCommand("SET QUOTED_IDENTIFIER ON; "+sql,c);
        return Convert.ToInt64(await command.ExecuteScalarAsync(),CultureInfo.InvariantCulture);
    }
    private static string Cost(decimal? cost)=>cost?.ToString(CultureInfo.InvariantCulture)??"NULL";
    private string Move(string key,int line,int qty,decimal? cost,int location,string source)
    {
        var p=Products[key];
        return $"""
            DECLARE @lot INT=NULL;
            {(cost is null ? $"SELECT @lot=id FROM inventory.lots WHERE product_id={p} AND kind='provisional';" : "")}
            IF @lot IS NULL BEGIN
              INSERT inventory.lots(product_id,kind,unit_cost,received_at) VALUES({p},'{(cost is null ? "provisional" : "count_adjust")}',{Cost(cost)},'2026-12-01'); SET @lot=SCOPE_IDENTITY();
            END;
            INSERT inventory.stock_moves(product_id,lot_id,location_id,qty_change,unit_cost,doc_type,{(source=="count"?"count_line_id":"disposal_line_id")},user_id)
              VALUES({p},@lot,{location},{qty},{Cost(cost)},'{(source=="count"?"count_adjust":"disposal")}',{line},{Data.OwnerId});
            """;
    }
    public async Task<int> Disposal(string key,int qty,decimal? cost,string reason="expired",int location=1,int? doc=null,string at="2026-12-09T01:00:00",bool moves=true)
    {
        var id=doc??(int)await Scalar($"INSERT inventory.disposals(status,created_by,decided_by,decided_at) VALUES('approved',{Data.OwnerId},{Data.OwnerId},'{at}');SELECT CAST(SCOPE_IDENTITY() AS INT);");
        var line=(int)await Scalar($"INSERT inventory.disposal_lines(disposal_id,product_id,location_id,base_qty,reason) VALUES({id},{Products[key]},{location},{qty},'{reason}');SELECT CAST(SCOPE_IDENTITY() AS INT);");
        if(moves)await Data.SqlAsync(Move(key,line,-qty,cost,location,"disposal"));
        return id;
    }
    public async Task<int> Count(string key,int qty,decimal? cost=1,string reason="loss",int location=1,decimal? snapshotKnown=null,long snapshotUnknown=0,(int Qty,decimal? Cost)[]? parts=null,string at="2026-12-09T01:00:00")
    {
        var id=(int)await Scalar($"INSERT inventory.stock_counts(scope_type,status,created_by,submitted_by,submitted_at,approved_by,approved_at) VALUES('full','approved',{Data.OwnerId},{Data.OwnerId},'{at}',{Data.OwnerId},'{at}');SELECT CAST(SCOPE_IDENTITY() AS INT);");
        var line=(int)await Scalar($"INSERT inventory.count_lines(count_id,product_id,location_id,system_qty,moves_during,counted_qty,reason) VALUES({id},{Products[key]},{location},{qty},0,0,'{reason}');SELECT CAST(SCOPE_IDENTITY() AS INT);");
        foreach(var part in parts??[(-qty,cost)])await Data.SqlAsync(Move(key,line,part.Qty,part.Cost,location,"count"));
        // Trước migration, bỏ duy nhất dữ liệu snapshot để red vẫn là endpoint404, không lỗi setup SQL.
        if(snapshotKnown is not null)await Data.SqlAsync($"IF OBJECT_ID('inventory.count_loss_snapshots') IS NOT NULL INSERT inventory.count_loss_snapshots(count_line_id,snapshot_version,base_qty,known_base_qty,unknown_base_qty,known_cost) VALUES({line},1,{qty},{qty-snapshotUnknown},{snapshotUnknown},{Cost(snapshotKnown)});");
        return line;
    }
    public async Task F1()
    {
        await Reset();foreach(var k in new[]{"A","B","C","D","E"})await Product(k);
        var a=await Disposal("A",2,1000.25m);var b=await Disposal("B",3,500,"broken",2);
        await Disposal("A",1,1000.25m,"damaged",doc:a);await Disposal("C",4,0,"other",2,b);await Disposal("E",2,null);
        await Count("A",2,reason:"loss",location:2,snapshotKnown:1200.5m,snapshotUnknown:1,parts:[(-1,1200.5m),(-1,null)]);
        await Count("D",1,2000,"unknown",snapshotKnown:2000);await Count("B",1,.5m,"other",2);
        await Count("E",1,location:2,parts:[(-1,100m),(-3,100m),(3,null)]);
        await Data.SqlAsync($"UPDATE catalog.products SET status='inactive' WHERE id={Products["D"]};UPDATE catalog.products SET name=N'Nước mẫu' WHERE id IN ({Products["A"]},{Products["E"]});");
    }
    public async Task<string> Audit()
    {
        await using var c=new SqlConnection(Data.ConnectionString);await c.OpenAsync();
        await using var q=new SqlCommand("SELECT (SELECT (SELECT * FROM inventory.stock_moves ORDER BY id FOR JSON PATH) moves,(SELECT * FROM inventory.stock ORDER BY lot_id,location_id FOR JSON PATH) stock,(SELECT * FROM inventory.lots ORDER BY id FOR JSON PATH) lots,(SELECT * FROM inventory.count_lines ORDER BY id FOR JSON PATH) lines,(SELECT * FROM inventory.count_loss_snapshots ORDER BY count_line_id FOR JSON PATH) snapshots,(SELECT * FROM sales.sales ORDER BY seq FOR JSON PATH) sales FOR JSON PATH,WITHOUT_ARRAY_WRAPPER)",c);
        return (string)(await q.ExecuteScalarAsync())!;
    }
    public async Task<int> ApiCount(string key,int counted,string reason="loss")
    {
        var doc=await Data.SendAsync("/api/stock-counts",HttpMethod.Post,new{scopeType="location",locationId=1},201);var id=doc!["id"]!.GetValue<int>();
        await Data.SendAsync($"/api/stock-counts/{id}/lines",HttpMethod.Put,new{productId=Products[key],locationId=1,countedQty=counted});
        var submitted=await Data.SendAsync($"/api/stock-counts/{id}/submit",HttpMethod.Post,new{skipUncounted=true});
        var line=submitted!["lines"]!.AsArray().Single(l=>l!["productId"]!.GetValue<int>()==Products[key])!;
        if(submitted["status"]!.GetValue<string>()=="submitted")await Data.SendAsync($"/api/stock-counts/{id}/approve",HttpMethod.Post,new{lines=new[]{new{lineId=line["id"]!.GetValue<int>(),reason,adjustUnitCost=100}}});
        await Data.SqlAsync($"UPDATE inventory.stock_counts SET approved_at='2026-12-09T01:00:00' WHERE id={id};");
        return line["id"]!.GetValue<int>();
    }
}
