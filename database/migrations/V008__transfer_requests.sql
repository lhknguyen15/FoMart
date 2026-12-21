-- UC-07. Phiếu cũ và phiếu tự động không có khóa yêu cầu thủ công.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
ALTER TABLE inventory.transfers ADD request_id UNIQUEIDENTIFIER NULL, request_body NVARCHAR(MAX) NULL;
EXEC(N'CREATE UNIQUE INDEX UX_transfers_request ON inventory.transfers(request_id) WHERE request_id IS NOT NULL');
EXEC(N'CREATE UNIQUE INDEX UX_transfers_sale_source ON inventory.transfers(sale_id,from_location_id) WHERE sale_id IS NOT NULL');
COMMIT;
