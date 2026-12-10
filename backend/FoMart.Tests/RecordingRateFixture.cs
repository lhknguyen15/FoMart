using System.Text.Json.Nodes;
using Xunit;

namespace FoMart.Tests;

// UC-10, oracle e5c24d7 đã duyệt; chỉ SQL container riêng, không database người dùng.
public sealed class RecordingRateFixture : IAsyncLifetime
{
    public LossFixture Seed { get; } = new();
    public GrossProfitFixture Data => Seed.Data;
    public Dictionary<string,int> Products => Seed.Products;
    public ReportTestClock Clock => Seed.Seed.Seed.Clock;
    public Guid FirstSale { get; private set; }
    public Task InitializeAsync() => Seed.InitializeAsync();
    public Task DisposeAsync() => Seed.DisposeAsync();
    public async Task Reset()
    {
        await Data.SqlAsync("UPDATE inventory.stock_counts SET status='cancelled',approved_by=NULL,approved_at=NULL WHERE status IN ('counting','submitted');");
        // Bù base unit của fixture thiếu dữ liệu ở case trước, để API count toàn vị trí vẫn hợp lệ.
        await Data.SqlAsync("INSERT catalog.product_units(product_id,name,factor,sale_price,is_base,is_default_purchase) SELECT p.id,N'chai',1,0,1,1 FROM catalog.products p WHERE NOT EXISTS(SELECT 1 FROM catalog.product_units u WHERE u.product_id=p.id AND u.is_base=1);");
        await Seed.Reset();
    }
    public Task<JsonNode> Report(string query="?from=2026-12-01&to=2026-12-06",int status=200,string? token=null) => Seed.Seed.Seed.Report(query,status,token,"/api/reports/recording-rate");
    public async Task Product(string key,long price=100)
    {
        await Seed.Product(key);
        await Data.SqlAsync($"UPDATE catalog.product_units SET sale_price={price} WHERE product_id={Products[key]};");
    }
    public Task<Guid> Sale(long amount,string at="2026-12-01T01:00:00",string? key=null,Guid? id=null,string status="paid",string method="cash") => Data.LineAsync(key is null?null:"SM"+key,amount,null,at,id,status,method);
    public Task<int> Count(string key,int qty=1,string at="2026-12-01T01:00:00",string reason="unrecorded_sale") => Seed.Count(key,qty,reason:reason,at:at,parts:qty==0?[]:null);
    public async Task F1(bool complete=false)
    {
        await Reset();await Product("A",2000);await Product("B",3000);
        Products["C"]=(int)await Seed.Scalar($"INSERT catalog.products(name,created_by) VALUES(N'RR missing base',{Data.OwnerId});SELECT CAST(SCOPE_IDENTITY() AS INT);");
        await Product("D",0);
        FirstSale=await Sale(10000,key:"A");await Sale(10000,id:FirstSale);
        await Sale(10000,key:"B",method:"transfer");await Sale(15000,"2026-12-02T01:00:00","A");
        await Sale(1000,"2026-12-03T01:00:00","D");await Sale(0,"2026-12-05T01:00:00");
        var a=await Count("A",2);var b=await Count("B");
        await Data.SqlAsync($"UPDATE inventory.count_lines SET count_id=(SELECT count_id FROM inventory.count_lines WHERE id={a}) WHERE id={b};");
        await Count("A",1,"2026-12-02T01:00:00");await Count("C",1,"2026-12-03T01:00:00");
        await Count("D",3,"2026-12-04T01:00:00");await Count("B",2,"2026-12-05T01:00:00");
        await Data.SqlAsync($"UPDATE catalog.products SET name=N'Nước mẫu' WHERE id IN ({Products["A"]},{Products["D"]});UPDATE catalog.products SET status='inactive' WHERE id={Products["D"]};");
        if(complete)await Complete();
    }
    public Task Complete()=>Data.SqlAsync($"INSERT catalog.product_units(product_id,name,factor,sale_price,is_base,is_default_purchase) VALUES({Products["C"]},N'chai',1,5000,1,1);");
}
