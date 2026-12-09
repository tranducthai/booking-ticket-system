-- Saved hall designs an organizer can reuse.
CREATE TABLE "SeatMapTemplate" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeatMapTemplate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SeatMapTemplate_ownerId_idx" ON "SeatMapTemplate"("ownerId");
