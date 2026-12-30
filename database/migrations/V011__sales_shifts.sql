SET XACT_ABORT ON;
BEGIN TRANSACTION;

CREATE TABLE sales.shifts (
    id uniqueidentifier NOT NULL PRIMARY KEY,
    seller_id int NOT NULL REFERENCES auth.users(id),
    opened_at datetime2(3) NOT NULL,
    closed_at datetime2(3) NULL,
    closed_by int NULL REFERENCES auth.users(id),
    close_id uniqueidentifier NULL,
    reason nvarchar(300) NULL,
    handover nvarchar(max) NULL,
    CONSTRAINT UQ_shifts_seller UNIQUE (id, seller_id),
    CONSTRAINT CK_shifts_close CHECK (
        (closed_at IS NULL AND closed_by IS NULL AND close_id IS NULL AND reason IS NULL AND handover IS NULL)
        OR (closed_at IS NOT NULL AND closed_at >= opened_at AND closed_by IS NOT NULL
            AND close_id IS NOT NULL AND handover IS NOT NULL AND ISJSON(handover)=1
            AND (closed_by=seller_id OR LEN(TRIM(ISNULL(reason,N'')))>=5)))
);
CREATE UNIQUE INDEX UX_shifts_active ON sales.shifts(seller_id) WHERE closed_at IS NULL;
CREATE INDEX IX_shifts_history ON sales.shifts(seller_id,opened_at DESC);
ALTER TABLE sales.sales ADD shift_id uniqueidentifier NULL;
EXEC(N'ALTER TABLE sales.sales ADD CONSTRAINT FK_sales_shift_seller
    FOREIGN KEY (shift_id,created_by) REFERENCES sales.shifts(id,seller_id);
CREATE INDEX IX_sales_shift ON sales.sales(shift_id,seq) INCLUDE (code,status,total,payment_method)
    WHERE shift_id IS NOT NULL;');
DENY DELETE ON sales.shifts TO fomart_app;
EXEC(N'DENY UPDATE (shift_id) ON sales.sales TO fomart_app;');
COMMIT;
