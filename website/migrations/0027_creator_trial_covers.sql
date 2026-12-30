-- Larger covers for the January creator trial. The old ones were small, or lost the top of the logo on the game page.
-- Deploy the site first, because the pictures are part of it.
-- Sprout Valley and Die in the Dungeon CLASSIC use the art from their itch.io pages, A Dance of Fire and Ice its Steam art.
UPDATE games SET thumbnail_url = 'https://capslock.run/images/covers/sprout-valley.webp' WHERE slug = 'sprout-valley';
UPDATE games SET thumbnail_url = 'https://capslock.run/images/covers/polytrack.webp' WHERE slug = 'polytrack';
UPDATE games SET thumbnail_url = 'https://capslock.run/images/covers/a-dance-of-fire-and-ice.webp' WHERE slug = 'a-dance-of-fire-and-ice';
UPDATE games SET thumbnail_url = 'https://capslock.run/images/covers/die-in-the-dungeon-classic.webp' WHERE slug = 'die-in-the-dungeon-classic';
