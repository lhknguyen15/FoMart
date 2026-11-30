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
