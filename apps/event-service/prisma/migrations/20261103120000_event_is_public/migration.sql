-- An event shows on the buyers' site only once it is made public (after approval / creation).
ALTER TABLE "Event" ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT false;

-- Events already on sale (or canceled after being on sale) were visible before this flag existed: keep them visible.
UPDATE "Event" SET "isPublic" = true WHERE "status" IN ('PUBLISHED', 'CANCELED');
