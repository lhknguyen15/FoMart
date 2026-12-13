# ADR-0010 · Đối chiếu nhập hàng theo đơn vị cơ sở

13/12/2026 · UC-04, SC-09/10. Chốt theo [kế hoạch 136bf75](../order-receiving-test-plan.md), R1–R6. Liên quan [ADR-0009](0009-purchase-order-confirmation.md).

## Bối cảnh

Đơn đặt có thể chia thành nhiều chuyến và nhiều lô. Hai lốc sáu lon và ba lon lẻ tương đương 15 lon. Cột received_qty kiểu INT theo đơn vị đặt chỉ biểu diễn hai lốc nguyên. Đối chiếu bằng cột này sẽ bỏ sót ba lon.

## Quyết định

- Gắn tối đa một đơn cho mỗi phiếu nhập. Chọn lúc tạo hoặc đổi khi nháp trống. Khóa nhà cung cấp theo đơn. Giữ nhập trực tiếp độc lập. Hàng ngoài đơn nhập riêng.
- Chỉ nhận trên đơn ordered hoặc partial có đủ dữ liệu chốt, mỗi sản phẩm một dòng, nhà cung cấp còn hoạt động và tiến độ khớp chứng từ. Chủ tiệm xem SC-09. Nhân viên có danh sách nhận tối giản tại SC-10, giữ giới hạn giá của cửa hàng.
- Cộng base_qty theo purchase_order_id và product_id của các phiếu completed, mọi vị trí. Lấy lượng đặt nhân hệ số V006 làm mốc. received_qty giữ phần nguyên. API trả cả receivedBaseQty và remainderBaseQty. Không dựng lại số lẻ cho phiếu thiếu dữ liệu chốt.
- Trước khi chốt, đối chiếu cả hàng không có trong chuyến. Thừa tăng cần xác nhận riêng với cảnh báo hạn dùng. Tồn tăng đúng lượng thực. Không bù thừa giữa các sản phẩm.
- Phiên bản xem lại dựa trên rowversion của phiếu nhập và phiếu đặt. Sửa dòng phải cập nhật phiên bản đầu phiếu kể cả khi tổng tiền giữ nguyên. Khóa ghi theo phiếu nhập rồi đến phiếu đặt, kiểm tra lại trong giao dịch. Khi mất phản hồi, đọc lại phiếu nhập theo ID.
- Ghi kho và tính lại tiến độ sau khi đổi trạng thái phiếu nhập trong cùng giao dịch. Chưa nhận gì là ordered, đủ tất cả mặt hàng là received, còn lại là partial. Chủ tiệm có thể đảo chuyến nếu chưa sử dụng lô. Không thay đổi tin nhắn ban đầu.

## Hệ quả

Tận dụng khóa ngoại và dữ liệu V001–V006. Không tạo V007, không sửa scaffold hoặc lịch sử. Cần V006 trước khi triển khai API. Phép tổng hợp phụ thuộc số dòng nhập, cần đo hiệu năng với dữ liệu lớn. Xem [bằng chứng và giới hạn](../order-receiving-test-results.md).
