using Microsoft.Data.SqlClient;
using Xunit;

namespace FoMart.Tests;

public sealed partial class PurchaseOrderTests
{
    [Fact]
    public async Task A24_A31_UncommittedOrderIsInvisibleAndSupplierChangeWaits()
    {
        var supplier = await f.Number("INSERT catalog.suppliers(name) VALUES('Before'); SELECT CAST(SCOPE_IDENTITY() AS int)");
        var body = f.F1();
        body["supplierId"] = supplier;
        await using var gate = new SqlConnection(f.Db.ConnectionString);
        await gate.OpenAsync();
        await using var tx = (SqlTransaction)await gate.BeginTransactionAsync();
        await using var hold = new SqlCommand("""
            EXEC sys.sp_getapplock @Resource='po-test-barrier', @LockMode='Exclusive', @LockOwner='Transaction';
            """, gate, tx);
        await hold.ExecuteNonQueryAsync();
        await f.Db.SqlAsync("""
            CREATE TRIGGER purchasing.po_test_pause ON purchasing.purchase_order_line_snapshots AFTER INSERT AS
            BEGIN
                DECLARE @result int;
                EXEC @result=sys.sp_getapplock @Resource='po-test-barrier', @LockMode='Shared',
                    @LockOwner='Transaction', @LockTimeout=15000;
                IF @result<0 THROW 51100,'Test barrier timed out',1;
            END
            """);
        try
        {
            // Wait for the actual blocking chain instead of relying on task start order.
            async Task<int> WaitForBlockedBy(int blocker)
            {
                using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
                while (true)
                {
                    var id = await f.Number($"SELECT COALESCE(MAX(session_id),0) FROM sys.dm_exec_requests WHERE blocking_session_id={blocker}");
                    if (id > 0) return id;
                    await Task.Delay(30, timeout.Token);
                }
            }
            var create = f.Post(body);
            int writer = await WaitForBlockedBy(gate.ServerProcessId);
            await f.Expect(404, Lookup(body));
            var change = f.Db.SqlAsync($"UPDATE catalog.suppliers SET name='After',is_active=0 WHERE id={supplier}");
            await WaitForBlockedBy(writer);
            await tx.CommitAsync();
            var created = await create;
            await change;
            Assert.Equal("Before", S(created, "supplierName"));
            Assert.Equal("Before", S(await f.Expect(200, Lookup(body)), "supplierName"));
            Assert.Equal(1, await f.Number($"SELECT COUNT(*) FROM catalog.suppliers WHERE id={supplier} AND is_active=0"));
        }
        finally
        {
            if (tx.Connection != null) await tx.RollbackAsync();
            await f.Db.SqlAsync("DROP TRIGGER purchasing.po_test_pause");
        }
    }
}
