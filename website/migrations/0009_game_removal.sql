-- Takes a game down everywhere without deleting it. Set removed_at back to NULL to restore it.
ALTER TABLE games ADD COLUMN removed_at INTEGER;

UPDATE games SET removed_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE slug IN ('coastal-world', 'hextris', 'skytop');
