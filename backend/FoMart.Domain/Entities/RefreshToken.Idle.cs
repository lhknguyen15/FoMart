using System.ComponentModel.DataAnnotations.Schema;

namespace FoMart.Domain.Entities;

// V007. Gỡ phần mở rộng này khi scaffold lại hai cột.
public partial class RefreshToken
{
    [Column("last_activity_at", TypeName = "datetime2(7)")]
    public DateTime? LastActivityAt { get; set; }

    [Column("idle_expires_at", TypeName = "datetime2(7)")]
    public DateTime? IdleExpiresAt { get; set; }
}
