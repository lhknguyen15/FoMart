using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

public sealed partial class PurchaseOrderTests
{
    [Fact] public async Task A27_PagingAndFilters()
    {
        var supplier=await f.Number("INSERT catalog.suppliers(name) VALUES(N'26 phiếu'); SELECT CAST(SCOPE_IDENTITY() AS int)");
        var ids=new List<int>();
        for(int i=0;i<26;i++) ids.Add(await f.Legacy(f.Pack,f.Orange,supplier,i==0?"partial":"ordered"));
        await f.Db.SqlAsync($"UPDATE purchasing.purchase_orders SET created_at='2026-12-12T05:00:00' WHERE supplier_id={supplier}");
        ids.Reverse();
        foreach(int page in new[]{1,2,3,int.MaxValue})
        {
            var data=await f.Expect(200,$"?supplierId={supplier}&page={page}");
            Assert.Equal(26,N(data,"totalCount"));
            Assert.Equal(25,N(data,"pageSize"));
            Assert.Equal(page,N(data,"page"));
            var expected=page>2 ? Enumerable.Empty<int>() : ids.Skip((page-1)*25).Take(25);
            Assert.Equal(expected,data["items"]!.AsArray().Select(r=>N(r!,"id")));
        }
        var filtered=await f.Expect(200,$"?supplierId={supplier}&status=partial");
        Assert.Equal(1,N(filtered,"totalCount"));
        Assert.Equal(ids[^1],N(Assert.Single(filtered["items"]!.AsArray())!,"id"));
    }

    [Theory][InlineData("page=0")][InlineData("page=-1")][InlineData("page=1.5")][InlineData("page=no")]
    [InlineData("page=2147483648")][InlineData("status=unknown")][InlineData("supplierId=-1")]
    public Task A28_InvalidQuery(string query) => f.Expect(400,"?"+query);

    [Theory][InlineData("ordered")][InlineData("partial")][InlineData("received")][InlineData("cancelled")]
    public async Task A29_Legacy(string status)
    {
        var id=await f.Legacy(f.Pack,f.Orange,f.An,status);
        var data=await f.Expect(200,$"/{id}");
        Assert.False(data["hasSnapshot"]!.GetValue<bool>());
        Assert.Null(data["message"]);
        Assert.Equal(status,S(data,"status"));
        Assert.Equal("Nước cam",S(First(data),"productName"));
        Assert.Equal(status switch {"received"=>4,"partial"=>1,_=>0},N(First(data),"receivedQty"));
    }

    [Fact] public async Task A29_CancelledSnapshot()
    {
        var created=await f.Post(f.F1());
        await f.Db.SqlAsync($"""
            UPDATE purchasing.purchase_orders SET status='cancelled',cancelled_by={f.Db.OwnerId},
                cancelled_at=SYSUTCDATETIME() WHERE id={created["id"]}
            """);
        var data=await f.Expect(200,Detail(created));
        Assert.True(data["hasSnapshot"]!.GetValue<bool>());
        Assert.Null(data["message"]);
    }

    [Fact] public async Task A30_CatalogGuard()
    {
        await f.Legacy(f.Four,f.Other,f.Binh);
        await f.Db.SendAsync($"/api/products/{f.Other}/units/{f.Four}",HttpMethod.Put,
            new { name="lốc",factor=5,salePrice=5000,isDefaultPurchase=true,isActive=true,confirmPriceWarning=true },409);
        Assert.Equal(f.Four,await f.Unit(f.Other,4));
    }

    [Fact] public async Task A30_SqlGuardWithoutStockOrSales()
    {
        await f.Legacy(f.Four,f.Other,f.Binh);
        Assert.Equal(0,await f.Number($"SELECT COUNT(*) FROM inventory.stock_moves WHERE product_id={f.Other}"));
        // Roll back even on V005 where the trigger currently accepts this edit.
        var error=await Assert.ThrowsAsync<SqlException>(()=>f.Db.SqlAsync($"""
            BEGIN TRANSACTION;
            UPDATE catalog.product_units SET factor=5 WHERE id={f.Four};
            ROLLBACK TRANSACTION;
            """));
        Assert.Equal(50002,error.Number);
    }

    [Theory][InlineData(true)][InlineData(false)]
    public async Task A31_CatalogCommitPrecedesOrder(bool disableSupplier)
    {
        var supplier=await f.Number("INSERT catalog.suppliers(name) VALUES(N'Concurrent'); SELECT CAST(SCOPE_IDENTITY() AS int)");
        var body=f.F1();
        body["supplierId"]=supplier;
        var product=await f.Number($"INSERT catalog.products(name,created_by) VALUES(N'PO race',{f.Db.OwnerId}); SELECT CAST(SCOPE_IDENTITY() AS int)");
        var unit=await f.Number($"""
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_base) VALUES({product},N'lon',1,1000,1);
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_default_purchase) VALUES({product},N'lốc',6,6000,1);
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """);
        body["lines"]![0]=PurchaseOrderFixture.Line(product,unit,6,4);
        await using var connection=new SqlConnection(f.Db.ConnectionString);
        await connection.OpenAsync();
        await using var tx=(SqlTransaction)await connection.BeginTransactionAsync();
        var change=disableSupplier ? $"UPDATE catalog.suppliers SET is_active=0 WHERE id={supplier}"
            : $"UPDATE catalog.product_units SET factor=12 WHERE id={unit}";
        await using var command=new SqlCommand("SET QUOTED_IDENTIFIER ON; "+change,connection,tx);
        await command.ExecuteNonQueryAsync();
        var pending=f.Send(body:body);
        await tx.CommitAsync();
        var result=await pending;
        Assert.Equal(409,result.Status);
        Assert.Equal(0,await f.Number($"SELECT COUNT(*) FROM purchasing.purchase_orders WHERE supplier_id={supplier}"));
    }

    [Fact] public async Task A32_V006Schema()
    {
        var files=Directory.GetFiles(System.IO.Path.Combine(f.Db.Root,"database","migrations"),"V006__*.sql");
        Assert.Single(files);
        Assert.Equal(1,await f.Number("""
            SELECT COUNT(*) FROM sys.columns c JOIN sys.tables t ON t.object_id=c.object_id
            JOIN sys.index_columns ic ON ic.object_id=c.object_id AND ic.column_id=c.column_id
            JOIN sys.indexes i ON i.object_id=ic.object_id AND i.index_id=ic.index_id
            WHERE t.schema_id=SCHEMA_ID('purchasing') AND c.name='request_id'
              AND TYPE_NAME(c.user_type_id)='uniqueidentifier' AND c.is_nullable=0 AND i.is_unique=1
              AND ic.key_ordinal=1 AND i.is_disabled=0
              AND NOT EXISTS(SELECT 1 FROM sys.index_columns j WHERE j.object_id=i.object_id AND j.index_id=i.index_id AND j.key_ordinal>1)
            """));
        Assert.Equal(0,await f.Number("""
            SELECT COUNT(*) FROM (
                SELECT schema_id,is_disabled,is_not_trusted FROM sys.foreign_keys
                UNION ALL SELECT schema_id,is_disabled,is_not_trusted FROM sys.check_constraints
            ) c WHERE schema_id=SCHEMA_ID('purchasing') AND (is_disabled=1 OR is_not_trusted=1)
            """));
    }

    [Fact] public async Task A33_AppRoleAndCrossOrderLink()
    {
        // Discover snapshot tables by FK rather than requiring an unapproved naming convention.
        var names=JsonNode.Parse(await f.Seed.Scalar("""
            SELECT DISTINCT QUOTENAME(OBJECT_SCHEMA_NAME(k.parent_object_id))+'.'+QUOTENAME(OBJECT_NAME(k.parent_object_id)) AS tbl
            FROM sys.foreign_keys k WHERE k.referenced_object_id IN
              (OBJECT_ID('purchasing.purchase_orders'),OBJECT_ID('purchasing.purchase_order_lines'))
            AND k.parent_object_id NOT IN (OBJECT_ID('purchasing.purchase_order_lines'),OBJECT_ID('purchasing.goods_receipts'))
            FOR JSON PATH
            """) ?? "[]")!.AsArray();
        Assert.Equal(2,names.Count);
        await f.Db.SqlAsync("CREATE USER po_role_check WITHOUT LOGIN; ALTER ROLE fomart_app ADD MEMBER po_role_check;");
        foreach(var row in names)
        {
            var table=S(row!,"tbl")!;
            Assert.Equal("1100",await f.Seed.Scalar($"""
                EXECUTE AS USER='po_role_check';
                SELECT CONCAT(HAS_PERMS_BY_NAME(N'{table}','OBJECT','SELECT'),HAS_PERMS_BY_NAME(N'{table}','OBJECT','INSERT'),
                  HAS_PERMS_BY_NAME(N'{table}','OBJECT','UPDATE'),HAS_PERMS_BY_NAME(N'{table}','OBJECT','DELETE'));
                REVERT;
                """));
        }
        var first=await f.Post(f.F1());
        var otherOrder=await f.Legacy(f.Four,f.Other,f.Binh);
        var error=await Assert.ThrowsAsync<SqlException>(()=>f.Db.SqlAsync($"""
            DECLARE @table nvarchar(300)=(SELECT TOP(1) QUOTENAME(OBJECT_SCHEMA_NAME(parent_object_id))+'.'+QUOTENAME(OBJECT_NAME(parent_object_id))
              FROM sys.foreign_keys WHERE referenced_object_id=OBJECT_ID('purchasing.purchase_order_lines'));
            DECLARE @sql nvarchar(max)=N'UPDATE '+@table+N' SET purchase_order_id={otherOrder}
              WHERE purchase_order_line_id={First(first)["id"]}';
            BEGIN TRANSACTION;
            EXEC sp_executesql @sql;
            ROLLBACK TRANSACTION;
            """));
        Assert.Equal(547,error.Number);
    }

    [Fact] public async Task A34_DirectReceiptStillIndependent()
    {
        var before=await f.Orders();
        int order=await f.Legacy(f.Four,f.Other,f.Binh);
        var data=await f.Seed.Read();
        // Sản phẩm riêng ngoài F1 và ngoài ngưỡng gợi ý, tránh phụ thuộc thứ tự xUnit.
        var receiptUnit=await f.Unit(f.Db.Products["A"],1);
        var receipt=await f.Db.SendAsync("/api/goods-receipts",HttpMethod.Post,
            new { locationId=1,lines=new[]{new {unitId=receiptUnit,qty=2,unitPrice=500}} },201);
        await f.Db.SendAsync($"/api/goods-receipts/{receipt!["id"]}/complete",HttpMethod.Post,new { confirmExpiryWarning=true });
        Assert.Equal(before+1,await f.Orders());
        Assert.Equal(1,await f.Number($"""
            SELECT COUNT(*) FROM purchasing.purchase_orders p JOIN purchasing.purchase_order_lines l ON l.purchase_order_id=p.id
            WHERE p.id={order} AND p.status='ordered' AND l.received_qty=0
            """));
        Assert.Equal(1,await f.Number($"SELECT COUNT(*) FROM purchasing.goods_receipts WHERE id={receipt["id"]} AND purchase_order_id IS NULL"));
        Assert.True(JsonNode.DeepEquals(data,await f.Seed.Read()));
        Assert.Empty((await f.Db.SendAsync("/api/stock/ledger-check"))!.AsArray());
    }
}
