-- An artist can be paused without being deleted.
ALTER TABLE "Artist" ADD COLUMN "isPaused" BOOLEAN NOT NULL DEFAULT false;
