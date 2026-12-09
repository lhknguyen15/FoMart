using System.Globalization;
using System.Text.Json.Nodes;
using Xunit;

namespace FoMart.Tests;

// Oracle trong plan 72810e3; dùng chứng từ/moves và SQL container riêng, không sửa stock.
public sealed class InventoryValueFixture : IAsyncLifetime
{
    public SlowMovingFixture Seed { get; } = new();
    public GrossProfitFixture Data => Seed.Data;
    public Dictionary<string,int> Products => Seed.Products;
    public Task InitializeAsync() => Seed.InitializeAsync();
    public Task DisposeAsync() => Seed.DisposeAsync();
    public Task<JsonNode> Report(string query="",int status=200,string? token=null) => Seed.Report(query,status,token,"/api/reports/inventory-value");
    public async Task Reset() { await Seed.Reset(); Seed.Clock.Now=DateTimeOffset.Parse("2026-12-09T05:00:00Z",CultureInfo.InvariantCulture); }
    public Task Product(string key) => Seed.Product(key);
    public Task Stock(string key,int qty,decimal? cost=1,int location=1,string? lot=null) => Data.SqlAsync(StockSql(key,qty,cost,location,lot));
    // lot=null tạo lô riêng; lot biểu thức SQL chọn lô sẵn có cho split-location/unknown bù trừ.
    public string StockSql(string key,int qty,decimal? cost=1,int location=1,string? lot=null)
    {
        var c=cost?.ToString(CultureInfo.InvariantCulture)??"NULL";
        return $"""
            DECLARE @lot INT,@count INT,@line INT;
            {(lot is null ? $"INSERT inventory.lots(product_id,kind,unit_cost,received_at) VALUES({Products[key]},'{(cost is null ? "provisional" : "count_adjust")}',{c},'2026-12-09T01:00:00'); SET @lot=SCOPE_IDENTITY();" : $"SET @lot=({lot});")}
            INSERT inventory.stock_counts(scope_type,status,created_by,submitted_by,submitted_at,approved_by,approved_at)
              VALUES('full','approved',{Data.OwnerId},{Data.OwnerId},SYSUTCDATETIME(),{Data.OwnerId},SYSUTCDATETIME()); SET @count=SCOPE_IDENTITY();
            INSERT inventory.count_lines(count_id,product_id,location_id,system_qty,moves_during,counted_qty,reason,adjust_unit_cost)
              VALUES(@count,{Products[key]},{location},{(qty<0 ? -qty : 0)},0,{(qty>0 ? qty : 0)},'other',{c}); SET @line=SCOPE_IDENTITY();
            INSERT inventory.stock_moves(product_id,lot_id,location_id,qty_change,unit_cost,doc_type,count_line_id,user_id)
              VALUES({Products[key]},@lot,{location},{qty},{c},'count_adjust',@line,{Data.OwnerId});
            """;
    }
    public string LastLot(string key)=>$"SELECT MAX(id) FROM inventory.lots WHERE product_id={Products[key]}";
    public async Task F1()
    {
        await Reset(); foreach(var k in new[]{"A","B","C","D","E","F","G","H"}) await Product(k);
        await Data.SqlAsync($"""
            UPDATE catalog.products SET category_id=(SELECT id FROM catalog.categories WHERE name=N'Đồ uống') WHERE id IN ({Products["A"]},{Products["E"]});
            UPDATE catalog.products SET category_id=(SELECT id FROM catalog.categories WHERE name=N'Thực phẩm') WHERE id IN ({Products["B"]},{Products["D"]},{Products["H"]});
            UPDATE catalog.products SET status='inactive' WHERE id={Products["D"]};
            UPDATE catalog.products SET name=N'Nước mẫu' WHERE id IN ({Products["A"]},{Products["E"]});
            """);
        await Stock("A",3,1000.25m); await Stock("A",2,1000.25m,2,LastLot("A")); await Stock("A",1,1200.5m,2);
        await Stock("B",-2,null);await Stock("B",5,500,2);await Stock("C",4,0);await Stock("D",-1,2000);
        await Stock("E",2,100);await Stock("E",-2,null,2);await Stock("H",2,null);await Stock("H",-2,null,2,LastLot("H"));
        // Dòng qty=0 tồn tại thực qua hai bút toán bù nhau.
        await Stock("G",1,999999);await Stock("G",-1,999999,1,LastLot("G"));
        await Data.SqlAsync($"UPDATE inventory.lots SET expiry_date='2020-01-01' WHERE product_id={Products["A"]};");
    }
}
