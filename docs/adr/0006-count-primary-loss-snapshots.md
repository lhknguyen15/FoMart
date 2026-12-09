# ADR-0006: Snapshot giá vốn phần thiếu thực của kiểm kê

- Trạng thái: Đã chấp nhận theo LS-D1…D5, người dùng duyệt “Tiếp tục thực hiện” ngày09/12/2026.
- Liên quan: UC-09/10, BR-02/06/11/13/19, ADR-0005; kế hoạch `078bba6`, PR #32.

ADR-0005 cho phép một dòng kiểm kê ghi cả primary allocation của diff và cặp cân bằng lô có tổng qty0. Giá vốn của mọi moveâm không phải giá vốn lượng mất vật chất. Ví dụ primary−1×100 rồinormalize−3×100/+3×NULL: tổn thất100, không400 và không tự trở thành thiếu vốn.

Thêm migrationV005 tạo inventory.count_loss_snapshots: PK/FK count_line_id, snapshot_version1, base_qty/known_base_qty/unknown_base_qty BIGINT, known_cost DECIMAL(28,4), recorded_at UTC. Constraint số không âm, base>0, known+unknown=base, knownqty0→cost0. App được select/insert nhưng không update/delete. Không backfill, không sửa migration cũ hoặc entity scaffold.

Khi duyệt mọi dòngdiff<0, lưu giá vốn/qty primary AllocationResult trước NormalizeLotsAsync, cùng transaction với moves và trạng tháiapproved. Bao gồm unrecorded_sale để giữ nguồn dữ liệu; báo cáo Tổn thất loại reason này. Không snapshotdiff0/dương/bỏqua, không thay thuật toán phân lô/cân bằng hoặc responseCount hiện có.

Report ưu tiên snapshot hợp lệ khớpabsdiff. Dòng lịch sử chưa snapshot chỉ dùng move snapshot nếu mọi move âm, tổngqty=diff và khớpproduct/location. Mixedmoves, thiếu/mismatch hoặc snapshot không hợp lệ: giữ lượng mất theo diff nhưng knownLoss0/lossNULL, unattributedLineCount1. Không đoán theoID, không dùnglotcosthiện tại. Disposal cũng kiểmtramtổngmovekhớpbaseqty trước địnhgiá.

Kỳ theo ngày duyệtVN, owneronly; countloss/unknown/otherâm được tính, unrecorded_sale/diff0/dương không tính. Cặpnormalize không phải tổn thất; thay đổi giá trị sổ do cân bằng lô nằm ngoài báo cáo. Scope có thiếu vốn/phân bổ thì fullNULL, giữ phần biết; decimalroundsaucộng, tiềnchuỗi/BigInt vượtInt64.

Snapshot bất biến giúp dữ liệu mới tách được phần thiếu thực; lịch sử có thể chưa đầy đủ và phải được giải thích trên UI. Rollback/retry/read-only/migration constraints và quyền phải được kiểm thử trước bàn giao, không sửa dữ liệu trong lúc đọc báo cáo.
