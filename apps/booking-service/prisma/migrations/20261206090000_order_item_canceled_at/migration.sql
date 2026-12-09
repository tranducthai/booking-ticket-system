-- A ticket canceled by its holder without a refund (OrderItem.canceledAt).
ALTER TABLE "OrderItem" ADD COLUMN "canceledAt" TIMESTAMP(3);
