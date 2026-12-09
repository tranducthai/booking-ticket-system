-- Resale sellers are paid by hand: an admin records when the money was sent.
ALTER TABLE "ResaleListing" ADD COLUMN "paidOutAt" TIMESTAMP(3);
ALTER TABLE "ResaleListing" ADD COLUMN "paidOutBy" TEXT;
