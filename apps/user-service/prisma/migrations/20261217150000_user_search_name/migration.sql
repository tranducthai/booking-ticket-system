-- Organizer search (GET /organizers?q=): accent-free, typo-tolerant name matching, same approach as
-- event-service's 20261217150000_event_search. Additive only, safe while the previous version runs.

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- unaccent() is only STABLE; this wrapper pins the dictionary and lower-cases (đ/Đ → d is in unaccent's rules).
-- `SET search_path FROM CURRENT` freezes this service's schema so the function finds the extension.
CREATE OR REPLACE FUNCTION search_fold(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  SET search_path FROM CURRENT
  AS $$ SELECT lower(unaccent('unaccent'::regdictionary, $1)) $$;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "searchName" TEXT;

-- CreateIndex
CREATE INDEX "User_searchName_idx" ON "User" USING GIN ("searchName" gin_trgm_ops);

CREATE OR REPLACE FUNCTION user_search_refresh() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  NEW."searchName" := search_fold(NEW."fullName");
  RETURN NEW;
END $$;
CREATE TRIGGER user_search_refresh BEFORE INSERT OR UPDATE OF "fullName" ON "User"
  FOR EACH ROW EXECUTE FUNCTION user_search_refresh();

-- Backfill.
UPDATE "User" SET "fullName" = "fullName";
