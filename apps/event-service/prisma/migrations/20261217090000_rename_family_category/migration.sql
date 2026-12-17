-- "Gia đình & Thiếu nhi" becomes "Tham quan & Trải nghiệm" (name and slug). Data only; a no-op where the category doesn't exist.
-- Events keep their categoryId, so they move with it.
UPDATE "Category" SET "name" = 'Tham quan & Trải nghiệm', "slug" = 'tham-quan-trai-nghiem' WHERE "slug" = 'gia-dinh-thieu-nhi';
