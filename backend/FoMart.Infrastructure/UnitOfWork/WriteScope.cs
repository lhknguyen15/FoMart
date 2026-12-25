using System.Data;
using FoMart.Application.Interfaces.UnitOfWork;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace FoMart.Infrastructure.UnitOfWork;

public sealed class WriteScope(IDbContextTransaction transaction, Action<bool, bool> notify, FoMartDbContext db) : IWriteScope
{
    private bool stockChanged;
    private bool salesChanged;

    public Task MarkBeforeSaleAsync(CancellationToken ct) => transaction.CreateSavepointAsync("BeforeSale", ct);

    public async Task UndoSaleAsync(CancellationToken ct)
    {
        await transaction.RollbackToSavepointAsync("BeforeSale", ct);
        db.ChangeTracker.Clear();
        stockChanged = salesChanged = false;
    }

    internal void Record(bool stock, bool sales)
    {
        stockChanged |= stock;
        salesChanged |= sales;
    }

    // Xác nhận transaction.
    public async Task CommitAsync(CancellationToken cancellationToken = default)
    {
        await transaction.CommitAsync(cancellationToken);
        if (stockChanged || salesChanged) notify(stockChanged, salesChanged);
    }

    // Không Commit trước đó thì transaction tự rollback.
    public ValueTask DisposeAsync() => transaction.DisposeAsync();

    // Mở transaction READ COMMITTED (database bật READ_COMMITTED_SNAPSHOT).
    // Khác FoMed: KHÔNG khóa toàn cục bằng sp_getapplock. Trừ kho khóa dòng UPDLOCK, ROWLOCK
    // trong StockRepository, nên hai máy bán khác sản phẩm không phải chờ nhau (NFR-06).
    internal static async Task<WriteScope> BeginAsync(FoMartDbContext dbContext, Action<bool, bool> notify, CancellationToken cancellationToken)
    {
        var transaction = await dbContext.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);
        return new WriteScope(transaction, notify, dbContext);
    }
}
