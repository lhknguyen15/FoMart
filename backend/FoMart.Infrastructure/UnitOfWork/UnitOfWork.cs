using FoMart.Application.Interfaces.Repositories;
using FoMart.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using FoMart.Application.Interfaces.UnitOfWork;
using FoMart.Infrastructure.Repositories;

namespace FoMart.Infrastructure.UnitOfWork;

public sealed partial class UnitOfWork(FoMartDbContext dbContext, IChangePublisher publisher, ILogger<UnitOfWork> logger) : IUnitOfWork
{
    // Repository được tạo lần đầu khi dùng tới và dùng chung DbContext của request,
    // nên không đăng ký từng repository trong Program.cs (khác FoMed).
    public IPaymentRepository PaymentRepository { get; } = new PaymentRepository(dbContext);
    private IStoreRepository? _storeRepository;
    private IUserRepository? _userRepository;
    private IProductRepository? _productRepository;
    private ICategoryRepository? _categoryRepository;
    private ISupplierRepository? _supplierRepository;
    private ILocationRepository? _locationRepository;
    private IGoodsReceiptRepository? _goodsReceiptRepository;
    private IOrderSuggestionRepository? _orderSuggestionRepository;
    private IPurchaseOrderRepository? _purchaseOrderRepository;
    private ITransferRepository? _transferRepository;
    private IStockRepository? _stockRepository;
    private ISaleRepository? _saleRepository;
    private IDisposalRepository? _disposalRepository;
    private IStockCountRepository? _stockCountRepository;
    private IReportRepository? _reportRepository;

    public IStoreRepository StoreRepository => _storeRepository ??= new StoreRepository(dbContext);

    public IUserRepository UserRepository => _userRepository ??= new UserRepository(dbContext);

    public IProductRepository ProductRepository => _productRepository ??= new ProductRepository(dbContext);

    public ICategoryRepository CategoryRepository => _categoryRepository ??= new CategoryRepository(dbContext);

    public ISupplierRepository SupplierRepository => _supplierRepository ??= new SupplierRepository(dbContext);

    public ILocationRepository LocationRepository => _locationRepository ??= new LocationRepository(dbContext);

    public IGoodsReceiptRepository GoodsReceiptRepository => _goodsReceiptRepository ??= new GoodsReceiptRepository(dbContext);
    public IOrderSuggestionRepository OrderSuggestionRepository => _orderSuggestionRepository ??= new OrderSuggestionRepository(dbContext);
    public IPurchaseOrderRepository PurchaseOrderRepository => _purchaseOrderRepository ??= new PurchaseOrderRepository(dbContext);

    public ITransferRepository TransferRepository => _transferRepository ??= new TransferRepository(dbContext);

    public IStockRepository StockRepository => _stockRepository ??= new StockRepository(dbContext);

    public ISaleRepository SaleRepository => _saleRepository ??= new SaleRepository(dbContext);

    public IDisposalRepository DisposalRepository => _disposalRepository ??= new DisposalRepository(dbContext);
    public IStockCountRepository StockCountRepository => _stockCountRepository ??= new StockCountRepository(dbContext);
    public IReportRepository ReportRepository => _reportRepository ??= new ReportRepository(dbContext);

    // Mở transaction cho nghiệp vụ ghi nhiều bảng.
    private WriteScope? active;

    public async Task<IWriteScope> BeginWriteAsync(CancellationToken cancellationToken = default)
    {
        active = await WriteScope.BeginAsync(dbContext, Notify, cancellationToken);
        return active;
    }

    // Lưu mọi thay đổi đang được theo dõi.
    public async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        var stock = false;
        var sales = false;
        foreach (var entry in dbContext.ChangeTracker.Entries())
        {
            stock |= entry.Entity is StockMove && entry.State == EntityState.Added;
            sales |= entry.Entity is Sale or PaymentTransaction && entry.State is EntityState.Added or EntityState.Modified;
            if (stock && sales) break;
        }
        var count = await dbContext.SaveChangesAsync(cancellationToken);
        if (stock || sales)
        {
            if (dbContext.Database.CurrentTransaction is null) Notify(stock, sales);
            else active?.Record(stock, sales);
        }
        return count;
    }

    private void Notify(bool stock, bool sales)
    {
        // Giao dịch đã ghi xong. Lỗi thông báo không được biến thành lỗi của chứng từ.
        try { publisher.Publish(stock, sales); }
        catch (Exception) { NotificationFailed(); }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Change publisher failed after commit.")]
    private partial void NotificationFailed();
}
