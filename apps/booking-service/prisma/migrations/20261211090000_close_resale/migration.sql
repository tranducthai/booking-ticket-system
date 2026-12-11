-- Ticket resale ("Bán lại vé") was removed from the product. Data-only: the
-- ResaleListing table, the RESALE order kind and its columns stay, so past
-- listings, sales and seller payouts remain on record.
--
-- Pairs with ticket-service 20261211090000_unlist_resale_tickets, which puts
-- every RESALE_LISTED ticket back to ISSUED.

-- A buyer's unpaid RESALE order: nothing to fulfil any more. A payment that
-- still lands on it hits the "already-EXPIRED order" path and is logged for
-- manual handling, like any late payment.
UPDATE "Order"
SET "status" = 'EXPIRED', "holdReleased" = true, "updatedAt" = CURRENT_TIMESTAMP
WHERE "kind" = 'RESALE' AND "status" = 'PENDING_PAYMENT';

-- Open listings (on sale, or reserved by the orders above) are withdrawn.
UPDATE "ResaleListing"
SET "status" = 'CANCELED', "reservedOrderId" = NULL, "updatedAt" = CURRENT_TIMESTAMP
WHERE "status" IN ('ACTIVE', 'RESERVED');
