using System.ComponentModel.DataAnnotations.Schema;

namespace FoMart.Domain.Entities;

// V008, bỏ phần mở rộng này khi scaffold lại các cột trên.
public partial class Transfer
{
    [Column("request_id")]
    public Guid? RequestId { get; set; }
    [Column("request_body")]
    public string? RequestBody { get; set; }
}
