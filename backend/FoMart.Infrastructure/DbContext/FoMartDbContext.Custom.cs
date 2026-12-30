using FoMart.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace FoMart.Infrastructure;

// Cấu hình EF viết tay. FoMartDbContext.cs là file scaffold: KHÔNG sửa, scaffold lại sẽ ghi đè.
// Thêm value converter, query filter... vào đây.
public partial class FoMartDbContext
{
    [System.Diagnostics.CodeAnalysis.SuppressMessage("Performance", "CA1822",
        Justification = "Implements the instance partial method declared by the scaffolded DbContext.")]
    partial void OnModelCreatingPartial(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Sale>().Property(s => s.PaymentSource).HasColumnName("payment_source");
        modelBuilder.Entity<Sale>().Property(s => s.ShiftId).HasColumnName("shift_id");
        var shifts = modelBuilder.Entity<SalesShift>();
        shifts.ToTable("shifts", "sales");
        shifts.HasKey(s => s.Id);
        shifts.Property(s => s.Id).ValueGeneratedNever();
        foreach (var field in shifts.Metadata.GetProperties())
            field.SetColumnName(System.Text.Json.JsonNamingPolicy.SnakeCaseLower.ConvertName(field.Name));
        var store = modelBuilder.Entity<Store>();
        store.Property(s => s.SePayEnabled).HasColumnName("sepay_enabled");
        store.Property(s => s.SePaySince).HasColumnName("sepay_since");
        store.Property(s => s.SePayFloor).HasColumnName("sepay_floor");
        var payments = modelBuilder.Entity<PaymentTransaction>();
        payments.ToTable("payment_transactions", "sales");
        payments.HasKey(p => p.Id);
        payments.Property(p => p.Id).ValueGeneratedNever();
        payments.Property(p => p.Version).IsRowVersion();
        foreach (var field in payments.Metadata.GetProperties())
            field.SetColumnName(System.Text.Json.JsonNamingPolicy.SnakeCaseLower.ConvertName(field.Name));

        // DATETIME2 lưu UTC nhưng SQL Server không lưu Kind. Gắn lại Utc khi đọc,
        // kể cả projection DTO, để JSON luôn có Z và trình duyệt không hiểu nhầm giờ địa phương (NFR-08).
        var utc = new ValueConverter<DateTime, DateTime>(
            value => value.Kind == DateTimeKind.Local ? value.ToUniversalTime() : value,
            value => DateTime.SpecifyKind(value, DateTimeKind.Utc));
        foreach (var entity in modelBuilder.Model.GetEntityTypes())
            foreach (var property in entity.GetProperties())
                if (property.ClrType == typeof(DateTime) || property.ClrType == typeof(DateTime?))
                    property.SetValueConverter(utc);
    }
}
