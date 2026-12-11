-- Ticket resale ("Bán lại vé") was removed from the product. A ticket that was
-- listed for resale goes back to its owner as a normal ticket, so it can be
-- checked in or canceled again. Data-only: the RESALE_LISTED enum value stays.
--
-- Pairs with booking-service 20261211090000_close_resale.
UPDATE "Ticket"
SET "status" = 'ISSUED'
WHERE "status" = 'RESALE_LISTED';
