-- Search: accent-free, weighted full-text over events (title, artists, organizer, venue, category,
-- description) plus typo-tolerant trigram matching on names. See EventsService.search / ArtistsService.
-- Everything here is additive, so the previous version keeps working while this runs (CLAUDE.md deploy rules).

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- unaccent() is only STABLE (its dictionary could change); this wrapper pins the dictionary and
-- lower-cases. unaccent's rules already map đ/Đ to d/D. `SET search_path FROM CURRENT` (here and on the
-- trigger functions) freezes the schema this migration ran in — the service's own (?schema= on
-- DATABASE_URL, else public) — so they find the extension and the tables whoever calls them.
CREATE OR REPLACE FUNCTION search_fold(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  SET search_path FROM CURRENT
  AS $$ SELECT lower(unaccent('unaccent'::regdictionary, $1)) $$;

-- AlterTable
ALTER TABLE "Event" ADD COLUMN "searchVector" tsvector, ADD COLUMN "searchText" TEXT;
ALTER TABLE "Artist" ADD COLUMN "searchName" TEXT;

-- CreateIndex
CREATE INDEX "Event_searchVector_idx" ON "Event" USING GIN ("searchVector");
CREATE INDEX "Event_searchText_idx" ON "Event" USING GIN ("searchText" gin_trgm_ops);
CREATE INDEX "Artist_searchName_idx" ON "Artist" USING GIN ("searchName" gin_trgm_ops);

-- Event: recomputed on every insert/update. Artists come from the lineup, the category name from Category.
CREATE OR REPLACE FUNCTION event_search_refresh() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE
  artists text := coalesce((SELECT string_agg(a.name, ' ' ORDER BY ea."order")
                              FROM "EventArtist" ea JOIN "Artist" a ON a.id = ea."artistId"
                             WHERE ea."eventId" = NEW.id), '');
  category text := coalesce((SELECT c.name FROM "Category" c WHERE c.id = NEW."categoryId"), '');
  -- Rich-text description: drop tags and entities, keep the words.
  plain text := regexp_replace(regexp_replace(coalesce(NEW.description, ''), '<[^>]*>', ' ', 'g'), '&[#a-zA-Z0-9]+;', ' ', 'g');
BEGIN
  NEW."searchVector" :=
       setweight(to_tsvector('simple', search_fold(coalesce(NEW.title, ''))), 'A')
    || setweight(to_tsvector('simple', search_fold(artists || ' ' || coalesce(NEW."organizerName", ''))), 'B')
    || setweight(to_tsvector('simple', search_fold(coalesce(NEW."venueName", '') || ' ' || coalesce(NEW."venueAddress", '') || ' ' || category)), 'C')
    || setweight(to_tsvector('simple', search_fold(plain)), 'D');
  NEW."searchText" := search_fold(concat_ws(' ', NEW.title, nullif(artists, ''), NEW."organizerName"));
  RETURN NEW;
END $$;

CREATE TRIGGER event_search_refresh BEFORE INSERT OR UPDATE ON "Event"
  FOR EACH ROW EXECUTE FUNCTION event_search_refresh();

-- A lineup change, an artist rename or a category rename re-runs the Event trigger for the events involved.
CREATE OR REPLACE FUNCTION event_search_touch_lineup() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  UPDATE "Event" SET "searchText" = NULL WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD."eventId" ELSE NEW."eventId" END;
  RETURN NULL;
END $$;
CREATE TRIGGER event_search_touch_lineup AFTER INSERT OR DELETE ON "EventArtist"
  FOR EACH ROW EXECUTE FUNCTION event_search_touch_lineup();

CREATE OR REPLACE FUNCTION artist_search_refresh() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  NEW."searchName" := search_fold(NEW.name);
  RETURN NEW;
END $$;
CREATE TRIGGER artist_search_refresh BEFORE INSERT OR UPDATE OF name ON "Artist"
  FOR EACH ROW EXECUTE FUNCTION artist_search_refresh();

CREATE OR REPLACE FUNCTION event_search_touch_artist() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  UPDATE "Event" SET "searchText" = NULL WHERE id IN (SELECT "eventId" FROM "EventArtist" WHERE "artistId" = NEW.id);
  RETURN NULL;
END $$;
CREATE TRIGGER event_search_touch_artist AFTER UPDATE OF name ON "Artist"
  FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name) EXECUTE FUNCTION event_search_touch_artist();

CREATE OR REPLACE FUNCTION event_search_touch_category() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  UPDATE "Event" SET "searchText" = NULL WHERE "categoryId" = NEW.id;
  RETURN NULL;
END $$;
CREATE TRIGGER event_search_touch_category AFTER UPDATE OF name ON "Category"
  FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name) EXECUTE FUNCTION event_search_touch_category();

-- Backfill existing rows (each UPDATE runs the BEFORE triggers above).
UPDATE "Artist" SET name = name;
UPDATE "Event" SET "searchText" = NULL;
