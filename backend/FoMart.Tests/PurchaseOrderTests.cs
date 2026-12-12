using System.IdentityModel.Tokens.Jwt;
using System.Text;
using System.Text.Json.Nodes;
using Microsoft.IdentityModel.Tokens;
using Xunit;
using static FoMart.Tests.PurchaseOrderFixture;

namespace FoMart.Tests;

[Collection("ReportWebHosts")]
public sealed partial class PurchaseOrderTests(PurchaseOrderFixture f) : IClassFixture<PurchaseOrderFixture>
{
    static int N(JsonNode node,string key) => node[key]!.GetValue<int>();
    static string? S(JsonNode node,string key) => node[key]?.GetValue<string>();
    static JsonNode First(JsonNode body) => body["lines"]![0]!;
    static string Lookup(JsonNode body) => $"/requests/{body["requestId"]}";
    static string Detail(JsonNode data) => $"/{data["id"]}";
    static string Preview(JsonNode data) =>
        $"Đặt hàng An – {data["code"]}\n1. Nước cam – 4 lốc (6 lon/lốc)\n2. Mì gà – 2 thùng (30 gói/thùng)";

    [Fact]
    public async Task Fixture_ApprovedStockSalesAndSuggestions()
    {
        var result = await f.Seed.Read();
        var items = result["items"]!.AsArray();
        Assert.Equal(3,items.Count);
        foreach (var (product,stock,sold,qty) in new[] { (f.Orange,"3","32","3"),(f.Milk,"2","28","2"),(f.Tea,"1","7","3") })
        {
            var row=items.Single(x=>N(x!,"productId")==product)!;
            Assert.Equal(stock,S(row,"stock"));
            Assert.Equal(sold,S(row,"soldBaseQty"));
            Assert.Equal(qty,S(row,"suggestedQty"));
        }
        Assert.Equal(50,await f.Number($"SELECT SUM(qty) FROM inventory.stock WHERE product_id={f.Noodles}"));
        Assert.Equal("2026-12-12T05:00:00Z",S(result,"updatedAt"));
        Assert.Empty((await f.Db.SendAsync("/api/stock/ledger-check"))!.AsArray());
        Assert.NotEqual(f.Db.OwnerToken,f.SecondOwner);
    }

    void VerifyF1(JsonNode data)
    {
        Assert.Matches("^DH[0-9]{8}$",S(data,"code"));
        Assert.Equal("ordered",S(data,"status"));
        Assert.Equal(f.Db.OwnerId,N(data,"createdBy"));
        Assert.Equal(f.An,N(data,"supplierId"));
        Assert.Equal("An",S(data,"supplierName"));
        Assert.Equal("2026-12-12T05:00:00Z",S(data,"createdAt"));
        Assert.Equal("Gọi trước khi giao",S(data,"note"));
        Assert.True(data["hasSnapshot"]!.GetValue<bool>());
        Assert.Equal(2,N(data,"lineCount"));
        var lines=data["lines"]!.AsArray();
        Assert.Equal(2,lines.Count);
        foreach (var (pos,p,u,name,unit,baseUnit,factor,qty,total) in new[] {
            (1,f.Orange,f.Pack,"Nước cam","lốc","lon",6,4,24),
            (2,f.Noodles,f.Box,"Mì gà","thùng","gói",30,2,60) })
        {
            var row=lines[pos-1]!;
            Assert.Equal(pos,N(row,"lineNo"));
            Assert.Equal(p,N(row,"productId"));
            Assert.Equal(u,N(row,"unitId"));
            Assert.Equal(name,S(row,"productName"));
            Assert.Equal(unit,S(row,"unitName"));
            Assert.Equal(baseUnit,S(row,"baseUnitName"));
            Assert.Equal(factor,N(row,"factor"));
            Assert.Equal(qty,N(row,"qty"));
            Assert.Equal(total,N(row,"baseQty"));
            Assert.Equal(0,N(row,"receivedQty"));
        }
        Assert.Equal(Preview(data),S(data,"message"));
    }

    [Fact] public async Task A01_Create()
    {
        int before=await f.Orders();
        var data=await f.Post(f.F1());
        VerifyF1(data);
        Assert.Equal(before+1,await f.Orders());
        Assert.Equal(2,await f.Number($"""
            SELECT COUNT(*) FROM purchasing.purchase_order_lines WHERE purchase_order_id={data["id"]}
            AND received_qty=0 AND ((product_id={f.Orange} AND unit_id={f.Pack} AND qty=4)
            OR (product_id={f.Noodles} AND unit_id={f.Box} AND qty=2))
            """));
    }

    [Fact] public async Task A02_SeparateSuppliers()
    {
        var first=await f.Post(f.F1());
        var second=await f.Post(f.F2());
        Assert.NotEqual(N(first,"id"),N(second,"id"));
        Assert.NotEqual(S(first,"code"),S(second,"code"));
        Assert.Equal(f.Binh,N(second,"supplierId"));
        Assert.Equal($"Đặt hàng Bình – {second["code"]}\n1. Trà xanh – 3 chai\n2. Nước cam – 1 lốc (4 lon/lốc)",S(second,"message"));
        Assert.Equal(2,await f.Number($"""
            SELECT COUNT(*) FROM catalog.products WHERE (id={f.Noodles} AND default_supplier_id={f.Binh})
            OR (id={f.Tea} AND default_supplier_id IS NULL)
            """));
    }

    [Theory]
    [InlineData("anonymous")][InlineData("expired")][InlineData("staff")]
    public async Task A03_A04_Access(string role)
    {
        await f.Db.SqlAsync("UPDATE core.stores SET staff_can_see_cost=1");
        var stale=new JwtSecurityToken("FoMart.Api","FoMart.Web",expires:DateTime.UtcNow.AddDays(-1),
            signingCredentials:new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(
                "FoMart-testcontainers-only-signing-key-at-least-32")),SecurityAlgorithms.HmacSha256));
        var token=role switch { "staff"=>f.Db.StaffToken,"expired"=>new JwtSecurityTokenHandler().WriteToken(stale),_=>"" };
        int expected=role=="staff"?403:401;
        var before=await f.Orders();
        var body=f.F1();
        await f.Post(body,expected,token);
        foreach (var suffix in new[]{"","/1",Lookup(body)}) await f.Expect(expected,suffix,token:token);
        Assert.Equal(before,await f.Orders());
    }

    [Theory][InlineData(null)][InlineData("invalid")][InlineData("00000000-0000-0000-0000-000000000000")]
    public Task A05_InvalidRequestId(string? value)
    {
        var body=f.F1();
        if (value is null) body.Remove("requestId"); else body["requestId"]=value;
        return f.Reject(body,400);
    }

    [Theory][InlineData(0,400)][InlineData(-1,400)][InlineData(int.MaxValue,404)][InlineData(null,409)]
    public Task A06_Supplier(int? id,int status)
    {
        var body=f.F1(); body["supplierId"]=id ?? f.Old;
        return f.Reject(body,status);
    }

    [Theory][InlineData(-1)][InlineData(0)][InlineData(1)][InlineData(100)][InlineData(101)]
    public async Task A07_LineCount(int count)
    {
        var body=f.F1();
        var lines=new JsonArray();
        if (count>0)
        {
            var start=await f.Number("SELECT MAX(id) FROM catalog.products");
            await f.Db.SqlAsync($"""
                INSERT catalog.products(name,created_by)
                SELECT TOP ({count}) CONCAT(N'PO ',object_id),{f.Db.OwnerId} FROM sys.objects CROSS JOIN
                    (VALUES(1),(2),(3),(4),(5)) x(n);
                INSERT catalog.product_units(product_id,name,factor,sale_price,is_base,is_default_purchase)
                SELECT id,N'lon',1,1,1,1 FROM catalog.products WHERE id>{start};
                """);
            var rows=JsonNode.Parse(await f.Seed.Scalar($"""
                SELECT (SELECT product_id,id FROM catalog.product_units WHERE product_id>{start} ORDER BY id FOR JSON PATH)
                """))!.AsArray();
            Assert.Equal(count,rows.Count);
            foreach (var row in rows) lines.Add(Line(N(row!,"product_id"),N(row!,"id"),1,1));
        }
        body["lines"]=count<0 ? null : lines;
        if (count is 1 or 100) Assert.Equal(count,N(await f.Post(body),"lineCount"));
        else await f.Reject(body,400);
    }

    [Theory][InlineData(true)][InlineData(false)]
    public Task A08_DuplicateProduct(bool sameUnit)
    {
        var body=f.F1();
        body["lines"]![1]=Line(f.Orange,sameUnit?f.Pack:f.Case,sameUnit?6:24,1);
        return f.Reject(body,400);
    }

    [Fact] public async Task A09_SameName()
    {
        var body=f.F1(); body["lines"]![1]=Line(f.Other,f.Four,4,1);
        var lines=(await f.Post(body))["lines"]!;
        Assert.Equal(6,N(lines[0]!,"factor")); Assert.Equal(4,N(lines[1]!,"factor"));
        Assert.Equal(f.Other,N(lines[1]!,"productId"));
    }

    [Theory]
    [InlineData("missingProduct",404)][InlineData("inactive",409)][InlineData("incomplete",409)]
    [InlineData("missingUnit",404)][InlineData("wrongUnit",409)][InlineData("inactiveUnit",409)]
    [InlineData("missingBase",409)][InlineData("inactiveBase",409)]
    [InlineData("zeroFactor",400)][InlineData("negativeFactor",400)][InlineData("changedFactor",409)]
    public async Task A10_A11_A12_Catalog(string variant,int expected)
    {
        var body=f.F1();
        var product=await f.Number($"""
            INSERT catalog.products(name,created_by) VALUES(N'PO variant',{f.Db.OwnerId});
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """);
        if (variant!="missingBase")
            await f.Db.SqlAsync($"INSERT catalog.product_units(product_id,name,factor,sale_price,is_base,is_active) VALUES({product},N'lon',1,1,1,{(variant=="inactiveBase"?0:1)})");
        var unit=await f.Number($"""
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_default_purchase,is_active)
            VALUES({product},N'lốc',6,6,1,{(variant=="inactiveUnit"?0:1)});
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """);
        if (variant is "inactive" or "incomplete")
            await f.Db.SqlAsync($"UPDATE catalog.products SET status='{variant}' WHERE id={product}");
        if (variant=="changedFactor") await f.Db.SqlAsync($"UPDATE catalog.product_units SET factor=12 WHERE id={unit}");
        body["lines"]![1]=Line(variant=="missingProduct"?int.MaxValue:product,
            variant switch { "missingUnit"=>int.MaxValue,"wrongUnit"=>f.Pack,_=>unit },
            variant switch { "negativeFactor"=>-1,"zeroFactor"=>0,_=>6 },1);
        await f.Reject(body,expected);
    }

    [Theory][InlineData(null)][InlineData("0")][InlineData("-2")][InlineData("1.5")][InlineData("2147483648")]
    public Task A13_InvalidQuantity(string? json)
    {
        var body=f.F1();
        if (json is null) First(body).AsObject().Remove("qty"); else First(body)["qty"]=JsonNode.Parse(json);
        return f.Reject(body,400);
    }

    [Theory][InlineData(357913941)][InlineData(357913942)]
    public async Task A14_BaseQuantityLimit(int qty)
    {
        var body=f.F1(); First(body)["qty"]=qty;
        if (qty==357913941) Assert.Equal(2147483646,N(First(await f.Post(body)),"baseQty"));
        else await f.Reject(body,400);
    }

    [Theory][InlineData(0)][InlineData(500)][InlineData(501)]
    public async Task A15_Note(int size)
    {
        var body=f.F1();
        var note=new string('a',size);
        body["note"]="  "+note+"  ";
        if (size>500) await f.Reject(body,400);
        else Assert.Equal(size==0?null:note,S(await f.Post(body),"note"));
    }

    [Fact] public async Task A16_ServerOwnedFields()
    {
        var body=f.F1();
        body["createdBy"]=int.MaxValue; body["code"]="X"; body["createdAt"]="2000-01-01T00:00:00Z";
        body["status"]="received"; First(body)["receivedQty"]=4;
        VerifyF1(await f.Post(body));
    }

    [Fact] public async Task A17_NoInventoryEffects()
    {
        async Task<string> Audit() => await f.Seed.Host.Audit()+await f.Seed.Scalar("""
            SELECT (SELECT (SELECT * FROM inventory.lots ORDER BY id FOR JSON PATH) lots,
              (SELECT * FROM purchasing.goods_receipts ORDER BY id FOR JSON PATH) receipts,
              (SELECT * FROM purchasing.receipt_lines ORDER BY id FOR JSON PATH) receiptLines,
              (SELECT id,needs_count FROM catalog.products ORDER BY id FOR JSON PATH) flags
            FOR JSON PATH,WITHOUT_ARRAY_WRAPPER)
            """);
        var before=await Audit();
        var suggestions=await f.Seed.Read();
        await f.Post(f.F1());
        Assert.Equal(before,await Audit());
        Assert.True(JsonNode.DeepEquals(suggestions,await f.Seed.Read()));
        Assert.Empty((await f.Db.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }

    [Fact] public async Task A18_AtomicRollback()
    {
        var before=await f.Orders();
        var lines=await f.Number("SELECT COUNT(*) FROM purchasing.purchase_order_lines");
        var body=f.F1();
        await f.Db.SqlAsync($"""
            CREATE TRIGGER purchasing.po_test_fail ON purchasing.purchase_order_lines AFTER INSERT AS
            BEGIN
                IF EXISTS(SELECT 1 FROM inserted WHERE product_id={f.Noodles})
                    THROW 50001, 'Test rollback on second item', 1;
            END
            """);
        try
        {
            var result=await f.Send(body:body);
            Assert.True(result.Status is 409 or 500,$"Expected rollback error, actual {result.Status}");
            Assert.Equal(before,await f.Orders());
            Assert.Equal(lines,await f.Number("SELECT COUNT(*) FROM purchasing.purchase_order_lines"));
        }
        finally { await f.Db.SqlAsync("DROP TRIGGER purchasing.po_test_fail"); }
        await f.Expect(404,Lookup(body));
        VerifyF1(await f.Post(body));
    }

    [Fact] public async Task A19_ReplayTrim()
    {
        var before=await f.Orders();
        var body=f.F1(); var result=await f.Post(body);
        body["note"]="Gọi trước khi giao";
        Assert.True(JsonNode.DeepEquals(result,await f.Post(body,200)));
        Assert.Equal(before+1,await f.Orders());
    }

    [Theory][InlineData("supplier")][InlineData("note")][InlineData("qty")][InlineData("factor")]
    [InlineData("order")][InlineData("owner")]
    public async Task A20_ReusedKeyConflict(string change)
    {
        var body=f.F1(); var saved=await f.Post(body);
        switch(change)
        {
            case "supplier": body["supplierId"]=f.Binh; break;
            case "note": body["note"]="Khác"; break;
            case "qty": First(body)["qty"]=5; break;
            case "factor": First(body)["factor"]=12; break;
            case "order": body["lines"]=new JsonArray(body["lines"]![1]!.DeepClone(),First(body).DeepClone()); break;
        }
        await f.Post(body,409,change=="owner"?f.SecondOwner:null);
        Assert.True(JsonNode.DeepEquals(saved,await f.Expect(200,Detail(saved))));
    }

    [Theory][InlineData(false)][InlineData(true)]
    public async Task A21_A22_ConcurrentConfirmation(bool conflict)
    {
        var before=await f.Orders();
        int lines=await f.Number("SELECT COUNT(*) FROM purchasing.purchase_order_lines");
        var body=f.F1();
        var requests=Enumerable.Range(0,conflict?2:8).Select(i=>{
            var clone=body.DeepClone().AsObject();
            if(conflict) First(clone)["qty"]=4+i;
            return clone;
        }).ToArray();
        var replies=await Task.WhenAll(requests.Select(request=>f.Send(body:request)));
        var statuses=string.Join(",",replies.Select(r=>r.Status).Order());
        Assert.Equal(conflict?"201,409":"200,200,200,200,200,200,200,201",statuses);
        int winner=Array.FindIndex(replies,r=>r.Status==201);
        var data=replies[winner].Envelope!["dataResponse"]!;
        Assert.Equal(N(First(requests[winner]),"qty"),N(First(data),"qty"));
        foreach (var result in replies.Where(r=>r.Status==200))
            Assert.True(JsonNode.DeepEquals(data,result.Envelope!["dataResponse"]));
        Assert.Equal(before+1,await f.Orders());
        Assert.Equal(lines+2,await f.Number("SELECT COUNT(*) FROM purchasing.purchase_order_lines"));
        Assert.True(JsonNode.DeepEquals(data,await f.Expect(200,Lookup(body))));
    }

    [Fact] public async Task A23_ExplicitReorder()
    {
        var a=await f.Post(f.F1()); var b=await f.Post(f.F1());
        Assert.NotEqual(N(a,"id"),N(b,"id"));
    }

    [Fact] public async Task A24_Lookup()
    {
        var body=f.F1();
        await f.Expect(404,Lookup(body));
        var created=await f.Post(body);
        Assert.True(JsonNode.DeepEquals(created,await f.Expect(200,Lookup(body))));
        await f.Expect(404,Lookup(body),token:f.SecondOwner);
    }

    [Fact] public async Task A25_F4_HistoricalSnapshot()
    {
        var body=f.F1(); var created=await f.Post(body);
        await f.Expect(404,"/2147483647");
        try
        {
            await f.Db.SqlAsync($"""
                UPDATE catalog.suppliers SET name=N'Đổi' WHERE id={f.An};
                UPDATE catalog.products SET name=N'Mới',status='inactive' WHERE id={f.Orange};
                UPDATE catalog.product_units SET name=N'Mới' WHERE id={f.Pack};
                UPDATE purchasing.purchase_orders SET status='partial' WHERE id={created["id"]};
                UPDATE purchasing.purchase_order_lines SET received_qty=1
                 WHERE purchase_order_id={created["id"]} AND product_id={f.Orange};
                """);
            var detail=await f.Expect(200,Detail(created));
            var replay=await f.Post(body,200);
            Assert.True(JsonNode.DeepEquals(detail,replay));
            Assert.Equal(N(created,"id"),N(replay,"id"));
            Assert.Equal("partial",S(replay,"status")); Assert.Equal(1,N(First(replay),"receivedQty"));
            Assert.Equal(Preview(created),S(replay,"message"));
            Assert.Equal("An",S(replay,"supplierName")); Assert.Equal("Nước cam",S(First(replay),"productName"));
            Assert.Equal("lốc",S(First(replay),"unitName")); Assert.Equal(6,N(First(replay),"factor"));
        }
        finally
        {
            await f.Db.SqlAsync($"""
                UPDATE catalog.suppliers SET name=N'An' WHERE id={f.An};
                UPDATE catalog.products SET name=N'Nước cam',status='active' WHERE id={f.Orange};
                UPDATE catalog.product_units SET name=N'lốc' WHERE id={f.Pack};
                """);
        }
    }

    [Fact] public async Task A26_PlainText()
    {
        try
        {
            await f.Db.SqlAsync($"UPDATE catalog.products SET name=N'Trà'+CHAR(13)+CHAR(10)+N'xanh'+CHAR(9)+N'<b>' WHERE id={f.Tea}");
            var data=await f.Post(f.F2());
            Assert.Equal($"Đặt hàng Bình – {data["code"]}\n1. Trà xanh <b> – 3 chai\n2. Nước cam – 1 lốc (4 lon/lốc)",S(data,"message"));
        }
        finally { await f.Db.SqlAsync($"UPDATE catalog.products SET name=N'Trà xanh' WHERE id={f.Tea}"); }
    }
}
