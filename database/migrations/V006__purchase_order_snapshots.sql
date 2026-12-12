-- UC-03 / ADR-0009. Không suy ngược thông tin đã đặt từ danh mục hiện hành.
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

CREATE TABLE purchasing.purchase_order_snapshots (
    purchase_order_id INT NOT NULL CONSTRAINT PK_po_snapshots PRIMARY KEY,
    request_id UNIQUEIDENTIFIER NOT NULL CONSTRAINT UQ_po_snapshots_request UNIQUE,
    supplier_name NVARCHAR(150) NOT NULL,
    CONSTRAINT FK_po_snapshots_order FOREIGN KEY (purchase_order_id) REFERENCES purchasing.purchase_orders(id)
);

-- Khóa ghép ngăn liên kết một snapshot với dòng của phiếu khác.
ALTER TABLE purchasing.purchase_order_lines ADD CONSTRAINT UQ_po_lines_parent UNIQUE (purchase_order_id,id);
CREATE INDEX IX_po_lines_unit ON purchasing.purchase_order_lines(unit_id);

CREATE TABLE purchasing.purchase_order_line_snapshots (
    purchase_order_line_id INT NOT NULL CONSTRAINT PK_po_line_snapshots PRIMARY KEY,
    purchase_order_id INT NOT NULL,
    line_no INT NOT NULL,
    product_name NVARCHAR(200) NOT NULL,
    unit_name NVARCHAR(30) NOT NULL,
    base_unit_name NVARCHAR(30) NOT NULL,
    factor INT NOT NULL,
    CONSTRAINT UQ_po_line_snapshot_position UNIQUE (purchase_order_id,line_no),
    CONSTRAINT FK_po_line_snapshot_header FOREIGN KEY (purchase_order_id)
        REFERENCES purchasing.purchase_order_snapshots(purchase_order_id),
    CONSTRAINT FK_po_line_snapshot_line FOREIGN KEY (purchase_order_id,purchase_order_line_id)
        REFERENCES purchasing.purchase_order_lines(purchase_order_id,id),
    CONSTRAINT CK_po_line_snapshot_factor CHECK (factor > 0),
    CONSTRAINT CK_po_line_snapshot_position CHECK (line_no BETWEEN 1 AND 100)
);

GRANT SELECT, INSERT ON purchasing.purchase_order_snapshots TO fomart_app;
GRANT SELECT, INSERT ON purchasing.purchase_order_line_snapshots TO fomart_app;
DENY UPDATE, DELETE ON purchasing.purchase_order_snapshots TO fomart_app;
DENY UPDATE, DELETE ON purchasing.purchase_order_line_snapshots TO fomart_app;

-- ALTER TRIGGER phải đứng đầu batch. Dùng cùng transaction với các bảng trên.
EXEC(N'
ALTER TRIGGER catalog.TR_product_units_lock_factor
ON catalog.product_units
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT (UPDATE(factor) OR UPDATE(is_base) OR UPDATE(product_id)) RETURN;
    IF EXISTS (
        SELECT 1 FROM inserted i JOIN deleted d ON d.id=i.id
        WHERE (i.factor<>d.factor OR i.is_base<>d.is_base OR i.product_id<>d.product_id)
          AND (EXISTS (SELECT 1 FROM inventory.stock_moves m WHERE m.product_id=d.product_id)
            OR EXISTS (SELECT 1 FROM sales.sale_lines sl WHERE sl.unit_id=d.id)
            OR EXISTS (SELECT 1 FROM purchasing.receipt_lines rl WHERE rl.unit_id=d.id)
            OR EXISTS (SELECT 1 FROM purchasing.purchase_order_lines po WHERE po.unit_id=d.id)))
        THROW 50002, N''Cannot change factor/base unit of a unit that has transactions (BR-12).'', 1;
END;');
COMMIT TRANSACTION;
GO
