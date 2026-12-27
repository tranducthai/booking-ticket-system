-- Orders bought with an artist's membership card (discount and/or presale window).
ALTER TABLE "Order" ADD COLUMN "memberPurchase" BOOLEAN NOT NULL DEFAULT false;

-- Existing orders: the discount is on record; a presale-only purchase (0% discount) before this column can't be told apart.
UPDATE "Order" SET "memberPurchase" = true WHERE "memberDiscountAmount" > 0;
