# ADR-0005: Kiểm kê mù, chốt biến động và cân bằng lô âm

- Trạng thái: Đã chấp nhận
- Ngày: 30/11/2026
- Liên quan: UC-09, SC-13, BR-02, BR-13, BR-14, BR-15, BR-19, BR-21; ADR-0002 mục 4.

## Quyết định

1. Dùng schema kiểm kê hiện có, không thêm migration. Phiếu có phạm vi `location`, `category`, `suggested`, `full`; có thể giới hạn vị trí trong ba phạm vi sau. Gợi ý gồm `needs_count`, chưa từng kiểm hoặc quá `stores.count_interval_days`. Snapshot gồm cả hàng tồn 0 và hàng ngừng bán còn cần kiểm.
2. Tạo phiếu khóa sản phẩm theo id tăng dần và chốt `system_qty` cho từng cặp sản phẩm × vị trí. Không cho hai phiếu đang đếm/chờ duyệt cùng chứa một cặp, tránh duyệt hai chênh lệch trên cùng nền tồn. Đóng hoặc hủy phiếu trước khi mở phiếu chồng phạm vi.
3. Khi gửi, dưới cùng khóa sản phẩm: `moves_during = tồn hiện tại - system_qty`. Đây là biến động ròng kể từ snapshot vì mọi nghiệp vụ đổi tồn đều ghi sổ. Không lọc bằng `created_at`: timestamp có độ chính xác mili giây và có thể trùng. Các luồng hoàn tất/hủy phiếu nhập, hủy hóa đơn cũng khóa sản phẩm trước khi ghi sổ.
4. Cột computed `count_lines.diff` tiếp tục là `counted_qty - (system_qty + moves_during)` (BR-19). Phiếu đã gửi khóa số đếm và chênh lệch. Lúc duyệt chỉ áp dụng **delta đã chốt**, không ép tồn về số đếm cũ; giao dịch phát sinh sau lúc gửi được giữ nguyên.
5. Đếm mù: API không trả số hệ thống, biến động, chênh lệch cho bất kỳ vai trò nào khi đang đếm. Sau gửi chỉ chủ tiệm nhận các số này và giá vốn điều chỉnh. API danh mục/tồn kho riêng vẫn hoạt động theo quyền hiện có; đếm mù là quy tắc của luồng kiểm kê, không phải thu hồi quyền xem tồn toàn ứng dụng.
6. `counted_qty = NULL` là chưa đếm, `0` là đếm không còn hàng. Gửi phiếu còn dòng NULL phải chọn bỏ qua rõ ràng; không đổi NULL thành 0, không điều chỉnh hoặc cập nhật ngày kiểm của dòng bỏ qua. Phiếu phải có ít nhất một dòng đã đếm.
7. Hàng phát hiện ngoài snapshot được thêm khi đang đếm, nếu thuộc phạm vi. Dòng mới lấy snapshot tại lúc thêm, rồi áp dụng BR-19 từ snapshot của chính dòng đó. Số đếm theo nhiều đơn vị được cộng và quy về đơn vị cơ sở trước khi gửi.
8. Nhân viên chỉ sửa/gửi phiếu mình lập; chủ tiệm có thể tiếp quản. Nhân viên gửi luôn chờ chủ duyệt, kể cả không lệch (BR-21). Chủ gửi phiếu không lệch thì đóng ngay. Chủ gửi phiếu lệch được xem kết quả, gán nguyên nhân rồi xác nhận điều chỉnh; không cần người duyệt thứ hai. Mọi dòng lệch phải có nguyên nhân khớp chiều; duyệt toàn phiếu trong một transaction.
9. Điều chỉnh âm trừ FEFO, kể cả lô hết hạn (không phải bán hàng). Điều chỉnh dương bù lô âm trước, phần dư tạo lô `count_adjust`; giá vốn nhập tay hoặc lô có giá gần nhất, thiếu giá vốn thì 409; sản phẩm quản lý hạn dùng phải có hạn dùng cho lô mới.
10. Sau áp dụng delta, cân bằng phần lô âm bằng lô dương theo FEFO ở cùng vị trí: ghi cặp `count_adjust` tổng 0 vào dòng kiểm kê. Áp dụng cả khi delta bằng 0. Ví dụ lô tạm −3 và lô nhập +10, tổng 7 đúng thực tế: duyệt kiểm kê 7 tạo +3 lô tạm và −3 lô nhập, kết quả 0 và 7. Không sửa giá vốn hóa đơn cũ hoặc chứng từ đã hoàn tất.
11. Cập nhật ngày kiểm gần nhất cho sản phẩm đã đếm; giữ `needs_count` nếu sau duyệt một vị trí của sản phẩm vẫn có tổng tồn âm. Khóa phiếu trước mọi thao tác ghi, khóa sản phẩm trước đọc/ghi tồn; `rowversion` và transaction là lưới an toàn. Gửi/duyệt hai lần trả 409.

## Hệ quả

- Tận dụng được schema đã chuẩn bị, không sửa entity scaffold.
- Toàn bộ biến động, kể cả cân bằng giữa lô, truy được về phiếu kiểm kê qua FK thật. Đối soát sổ kho phải rỗng sau mọi nhánh thành công hoặc rollback.
- Không dựng 10.000 dòng/input cùng lúc trên điện thoại: phần đếm hiển thị 40 dòng/trang, phần duyệt 25 dòng/trang; dữ liệu phiếu vẫn tải một lần. Phiếu vượt 10.000 cặp cần chia nhỏ phạm vi.
- Báo cáo doanh thu ước tính do bán không ghi nhận và tổng tổn thất theo kỳ thuộc UC-10; module này lưu nguyên nhân và sổ giá vốn để báo cáo sử dụng sau.
