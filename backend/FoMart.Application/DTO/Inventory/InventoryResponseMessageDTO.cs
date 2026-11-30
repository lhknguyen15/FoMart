namespace FoMart.Application.DTO.Inventory;

public static class InventoryResponseMessageDTO
{
    // Tồn kho
    public const string SearchStockSuccess = "Lấy tồn kho theo lô thành công.";
    public const string GetMovesSuccess = "Lấy thẻ kho thành công.";
    public const string LedgerConsistent = "Sổ kho khớp với tồn kho.";
    public const string LedgerMismatch = "Phát hiện {0} dòng tồn lệch khỏi sổ kho.";
    public const string ProductNotFound = "Không tìm thấy sản phẩm.";
    public const string InvalidDateRange = "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.";
    public const string InvalidExpiryFilter = "Bộ lọc hạn dùng không hợp lệ (warning, expired, near_expiry).";
    public const string GetExpirySummarySuccess = "Lấy tổng hợp hạn dùng thành công.";
    public const string SearchDisposalsSuccess = "Lấy danh sách phiếu hủy thành công.";
    public const string GetDisposalSuccess = "Lấy phiếu hủy thành công.";
    public const string CreateDisposalApproved = "Đã lập phiếu hủy và trừ tồn.";
    public const string CreateDisposalPending = "Đã lập phiếu hủy, chờ chủ tiệm duyệt (BR-21).";
    public const string ApproveDisposalSuccess = "Đã duyệt phiếu hủy và trừ tồn.";
    public const string RejectDisposalSuccess = "Đã từ chối phiếu hủy, tồn giữ nguyên.";
    public const string DisposalNotFound = "Không tìm thấy phiếu hủy.";
    public const string DisposalNotPending = "Phiếu hủy đã được duyệt hoặc từ chối trước đó.";
    public const string InvalidDisposalStatus = "Trạng thái phiếu hủy không hợp lệ (pending, approved, rejected).";
    public const string InvalidDisposalReason = "Dòng {0}: lý do hủy không hợp lệ (expired, broken, damaged, other).";
    public const string DisposalProductNotFound = "Dòng {0}: không tìm thấy sản phẩm.";
    public const string DisposalLocationNotFound = "Dòng {0}: không tìm thấy vị trí.";
    public const string DisposalLotNotFound = "Dòng {0}: lô không thuộc sản phẩm này.";
    public const string DisposalShortStock = "Dòng {0}: {1} tại {2} chỉ còn {3} {4} trong hệ thống, không hủy được {5}. Hãy kiểm kê trước hoặc giảm số lượng.";
    public const string Unauthorized = "Chưa đăng nhập hoặc phiên đăng nhập không hợp lệ.";
    public const string CountLoaded = "Đã lấy phiếu kiểm kê.";
    public const string CountNotFound = "Không tìm thấy phiếu kiểm kê.";
    public const string CountInvalidStatus = "Trạng thái kiểm kê không hợp lệ.";
    public const string CountInvalidScope = "Chọn phạm vi kiểm kê và vị trí hoặc nhóm hàng phù hợp.";
    public const string CountInvalidLocation = "Vị trí không tồn tại hoặc đã ngừng dùng.";
    public const string CountEmptyScope = "Phạm vi này chưa có sản phẩm hoặc vị trí để kiểm kê.";
    public const string CountTooLarge = "Phiếu vượt 10.000 dòng. Hãy chia theo vị trí hoặc nhóm hàng.";
    public const string CountOverlap = "Sản phẩm tại vị trí này đã có trong phiếu kiểm kê chưa đóng. Hãy hoàn tất hoặc hủy phiếu đó trước.";
    public const string CountNotCounting = "Phiếu đã gửi hoặc đã đóng, không thể sửa số đếm.";
    public const string CountNotCreator = "Chỉ người lập hoặc chủ tiệm được sửa và gửi phiếu này.";
    public const string CountOutsideScope = "Sản phẩm hoặc vị trí nằm ngoài phạm vi phiếu kiểm kê.";
    public const string CountNothingCounted = "Hãy nhập số đếm cho ít nhất một dòng.";
    public const string CountUncounted = "Còn dòng chưa đếm. Hãy nhập số đếm (kể cả 0) hoặc chọn bỏ qua dòng chưa đếm.";
    public const string CountOwnerOnly = "Chỉ chủ tiệm được thực hiện thao tác này.";
    public const string CountInvalidDecision = "Danh sách dòng duyệt không hợp lệ hoặc bị trùng.";
    public const string CountInvalidReason = "Hãy chọn nguyên nhân đúng chiều cho mọi dòng chênh lệch.";
    public const string CountNotSubmitted = "Phiếu chưa gửi hoặc đã được duyệt/hủy trước đó.";
    public const string CountClosed = "Phiếu đã đóng, không thể hủy hoặc sửa.";
    public const string CountMissingLot = "Không còn lô để điều chỉnh. Hãy kiểm tra lại thẻ kho.";
    public const string CountNeedsCost = "Chưa có giá vốn gần nhất. Hãy nhập giá vốn một đơn vị cơ sở cho dòng tăng tồn.";
    public const string CountNeedsExpiry = "Hãy nhập hạn dùng của lô điều chỉnh cho dòng tăng tồn có quản lý hạn dùng.";
}
