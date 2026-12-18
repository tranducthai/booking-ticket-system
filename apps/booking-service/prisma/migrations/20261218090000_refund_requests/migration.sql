-- Buyers ask to cancel a ticket and get the money back; an admin pays it back by bank transfer and approves.
-- Additive only (new type + new table): safe to run before the old containers are replaced.
CREATE TYPE "RefundRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN');

CREATE TABLE "RefundRequest" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "ticketLabel" TEXT NOT NULL,
    "performanceStartsAt" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "reasonNote" TEXT,
    "bankCode" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "status" "RefundRequestStatus" NOT NULL DEFAULT 'PENDING',
    "rejectReason" TEXT,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefundRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RefundRequest_status_createdAt_idx" ON "RefundRequest"("status", "createdAt");
CREATE INDEX "RefundRequest_ticketId_idx" ON "RefundRequest"("ticketId");
CREATE INDEX "RefundRequest_userId_idx" ON "RefundRequest"("userId");

-- One open request per ticket: a double submit (two tabs) gets a unique violation instead of a second request.
CREATE UNIQUE INDEX "RefundRequest_one_pending_per_ticket" ON "RefundRequest"("ticketId") WHERE "status" = 'PENDING';
