SET XACT_ABORT ON;
BEGIN TRANSACTION;

CREATE TABLE sales.offline_approvals (
    sale_id uniqueidentifier NOT NULL PRIMARY KEY REFERENCES sales.sales(id),
    approved_by int NOT NULL REFERENCES auth.users(id),
    approved_at datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    reason nvarchar(300) NOT NULL CHECK (LEN(TRIM(reason)) >= 5)
);
DENY UPDATE, DELETE ON sales.offline_approvals TO fomart_app;

COMMIT;
