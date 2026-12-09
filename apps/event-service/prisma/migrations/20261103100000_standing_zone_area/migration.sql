-- A standing zone can be painted on the hall canvas as an area (cells, no seats).
ALTER TABLE "SeatZone" ADD COLUMN "areaCells" JSONB;
