-- Data migration: add Scale 7 (Major Pentatonic, slug tizita-major) where it is missing.
--
-- 20260922000000_replace_curriculum_with_15_scales made Scale 7 only by renaming an
-- existing scale-1 row, so a database that never had scale-1 (every freshly migrated
-- one: CI, staging, a new local copy) ends up with 14 scales and a gap at Scale 7.
-- This inserts the row with the values in src/lib/curriculum.ts, and only when no
-- scale already uses its slug or its place in the order, so a database that has it
-- (production, where scale-1 was renamed) is left exactly as it is. It also waits for
-- the 15-scale curriculum (major-scale) to exist, so an empty database stays empty.
-- Scale 7 never had lesson rows in any migration, so none are added.

-- InsertRow
INSERT INTO "ScaleGroup" (id, slug, "order", code, title, "kinitName", formula, "roadmapId", "updatedAt")
SELECT gen_random_uuid()::text, 'tizita-major', 6, 'Scale 7', 'Major Pentatonic', 'Tizita Major', '1-2-3-5-6',
       (SELECT id FROM "Roadmap" WHERE id = 'roadmap-scales'),
       CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "ScaleGroup" WHERE slug = 'major-scale')
  AND NOT EXISTS (SELECT 1 FROM "ScaleGroup" WHERE slug = 'tizita-major' OR "order" = 6);
