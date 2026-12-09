-- ADR-0006 / LS-D3: chỉ phần primary allocation, không backfill lịch sử cân bằng lô.
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

CREATE TABLE inventory.count_loss_snapshots (
    count_line_id INT NOT NULL CONSTRAINT PK_count_loss_snapshots PRIMARY KEY,
    snapshot_version TINYINT NOT NULL CONSTRAINT DF_count_loss_version DEFAULT 1,
    base_qty BIGINT NOT NULL,
    known_base_qty BIGINT NOT NULL,
    unknown_base_qty BIGINT NOT NULL,
    known_cost DECIMAL(28,4) NOT NULL,
    recorded_at DATETIME2(3) NOT NULL CONSTRAINT DF_count_loss_recorded_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_count_loss_line FOREIGN KEY(count_line_id) REFERENCES inventory.count_lines(id),
    CONSTRAINT CK_count_loss_version CHECK(snapshot_version=1),
    CONSTRAINT CK_count_loss_qty CHECK(base_qty>0 AND known_base_qty>=0 AND unknown_base_qty>=0
        AND known_base_qty<=base_qty AND unknown_base_qty<=base_qty AND known_base_qty+unknown_base_qty=base_qty),
    CONSTRAINT CK_count_loss_cost CHECK(known_cost>=0 AND (known_base_qty>0 OR known_cost=0))
);
GRANT SELECT, INSERT ON inventory.count_loss_snapshots TO fomart_app;
DENY UPDATE, DELETE ON inventory.count_loss_snapshots TO fomart_app;
COMMIT TRANSACTION;
GO
