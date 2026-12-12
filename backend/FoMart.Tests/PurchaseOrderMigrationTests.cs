using System.Diagnostics;
using Microsoft.Data.SqlClient;
using Testcontainers.MsSql;
using Xunit;

namespace FoMart.Tests;

// Windows + sqlcmd. Chỉ dùng SQL Server riêng của test, chạy đúng script phát hành.
[Collection("ReportWebHosts")]
public sealed class PurchaseOrderMigrationTests
{
    [ManualReviewFact, Trait("Category", "Manual")]
    public async Task A32_A33_UpgradeLegacyAndExerciseRole()
    {
        await using var server = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2022-latest").Build();
        await server.StartAsync();
        var sql = new SqlConnectionStringBuilder(server.GetConnectionString()) { InitialCatalog = "FoMart_PO_Test" };
        var root = new DirectoryInfo(AppContext.BaseDirectory);
        while (!File.Exists(Path.Combine(root.FullName, "database", "migrate.ps1")))
            root = root.Parent ?? throw new DirectoryNotFoundException();
        var source = Path.Combine(root.FullName, "database");
        var stage = Path.Combine(root.FullName, "TestResults", "po-" + Guid.NewGuid().ToString("N"));
        var migrations = Directory.CreateDirectory(Path.Combine(stage, "migrations"));
        foreach (var name in new[] { "migrate.ps1", "00_create_database.sql" })
            File.Copy(Path.Combine(source, name), Path.Combine(stage, name));
        void CopyMigration(string pattern)
        {
            var file = Directory.GetFiles(Path.Combine(source, "migrations"), pattern).Single();
            File.Copy(file, Path.Combine(migrations.FullName, Path.GetFileName(file)));
        }
        async Task Migrate()
        {
            var start = new ProcessStartInfo("powershell.exe")
            {
                WorkingDirectory = stage, CreateNoWindow = true, UseShellExecute = false,
                RedirectStandardError = true,
                ArgumentList = { "-NoProfile", "-NonInteractive", "-Command",
                    "& ./migrate.ps1 -Server $env:PO_SQL -Database FoMart_PO_Test -User sa -Password $env:PO_PASS" }
            };
            start.Environment["PO_SQL"] = sql.DataSource;
            start.Environment["PO_PASS"] = sql.Password;
            using var process = Process.Start(start)!;
            var error = await process.StandardError.ReadToEndAsync();
            await process.WaitForExitAsync();
            Assert.True(process.ExitCode == 0, error.Replace(sql.Password, "***"));
        }
        async Task Execute(string statement)
        {
            await using var connection = new SqlConnection(sql.ConnectionString);
            await connection.OpenAsync();
            await using var command = new SqlCommand(statement, connection);
            await command.ExecuteNonQueryAsync();
        }
        for (int n = 1; n <= 5; n++) CopyMigration($"V{n:000}__*.sql");
        await Migrate();
        await Execute("""
            INSERT auth.users(name,phone,password_hash,role) VALUES('Owner','0900000001','unused','owner');
            INSERT catalog.suppliers(name) VALUES('An');
            INSERT catalog.products(name,created_by) VALUES('Tea',1);
            INSERT catalog.product_units(product_id,name,factor,sale_price,is_base) VALUES(1,'box',1,5000,1);
            INSERT purchasing.purchase_orders(supplier_id,created_by) VALUES(1,1);
            INSERT purchasing.purchase_order_lines(purchase_order_id,product_id,unit_id,qty) VALUES(1,1,1,4);
            """);
        CopyMigration("V006__*.sql");
        await Migrate();
        await Migrate();
        await Execute("""
            IF (SELECT COUNT(*) FROM dbo.schema_versions)<>6 OR EXISTS(SELECT 1 FROM purchasing.purchase_order_snapshots)
                OR NOT EXISTS(SELECT 1 FROM purchasing.purchase_order_lines WHERE purchase_order_id=1 AND qty=4)
                THROW 51000,'Legacy migration mismatch',1;
            CREATE USER po_tester WITHOUT LOGIN;
            ALTER ROLE fomart_app ADD MEMBER po_tester;
            EXECUTE AS USER='po_tester';
            INSERT purchasing.purchase_orders(supplier_id,created_by) VALUES(1,1);
            INSERT purchasing.purchase_order_lines(purchase_order_id,product_id,unit_id,qty) VALUES(2,1,1,6);
            INSERT purchasing.purchase_order_snapshots(purchase_order_id,request_id,supplier_name) VALUES(2,NEWID(),'An');
            INSERT purchasing.purchase_order_line_snapshots
              (purchase_order_line_id,purchase_order_id,line_no,product_name,unit_name,base_unit_name,factor)
              VALUES(2,2,1,'Tea','box','box',1);
            IF NOT EXISTS(SELECT 1 FROM purchasing.purchase_order_snapshots h JOIN purchasing.purchase_order_line_snapshots l
                ON h.purchase_order_id=l.purchase_order_id WHERE h.purchase_order_id=2) THROW 51001,'Read failed',1;
            REVERT;
            """);
        foreach (var table in new[] { "purchase_order_snapshots", "purchase_order_line_snapshots" })
        foreach (var command in new[] { $"DELETE FROM purchasing.{table}", $"UPDATE purchasing.{table} SET purchase_order_id=2" })
        {
            var ex = await Assert.ThrowsAsync<SqlException>(() => Execute($"EXECUTE AS USER='po_tester'; {command}; REVERT;"));
            Assert.Equal(229, ex.Number);
        }
    }
}
