SET XACT_ABORT ON;
BEGIN TRANSACTION;

ALTER TABLE core.stores ADD
    sepay_enabled bit NOT NULL CONSTRAINT DF_stores_sepay DEFAULT 0,
    sepay_since datetime2(3) NULL,
    sepay_floor bigint NOT NULL CONSTRAINT DF_stores_sepay_floor DEFAULT 0;

ALTER TABLE sales.sales ADD payment_source varchar(16) NULL
    CONSTRAINT CK_sales_payment_source CHECK (payment_source IN ('sepay','manual','assignment'));

CREATE TABLE sales.payment_transactions (
    id bigint NOT NULL PRIMARY KEY CHECK (id > 0),
    fingerprint binary(32) NOT NULL,
    amount bigint NOT NULL CHECK (amount > 0),
    difference bigint NOT NULL DEFAULT 0,
    occurred_at datetime2(3) NOT NULL,
    received_at datetime2(3) NOT NULL,
    sale_id uniqueidentifier NULL REFERENCES sales.sales(id),
    code varchar(10) NULL,
    status varchar(24) NOT NULL CHECK (status IN ('matched','awaiting_check','underpaid','unmatched','review','refund_needed')),
    source varchar(16) NOT NULL CHECK (source IN ('sepay','assignment','manual')),
    assigned_by int NULL REFERENCES auth.users(id),
    assigned_at datetime2(3) NULL,
    reason nvarchar(200) NULL,
    conflict bit NOT NULL DEFAULT 0,
    version rowversion NOT NULL,
    CHECK (status NOT IN ('matched','awaiting_check','underpaid') OR sale_id IS NOT NULL)
);
CREATE UNIQUE INDEX UX_payment_matched ON sales.payment_transactions(sale_id) WHERE status='matched';
CREATE INDEX IX_payment_sale ON sales.payment_transactions(sale_id, status);
CREATE INDEX IX_payment_recent ON sales.payment_transactions(received_at DESC,id DESC);
DENY DELETE ON sales.payment_transactions TO fomart_app;
COMMIT;
