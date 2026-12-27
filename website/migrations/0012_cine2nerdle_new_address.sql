-- Cine2Nerdle moved to a new address. The old one only shows a "We've moved" page.
UPDATE games
SET play_url = 'https://www.cinenerdle.app/',
    remix_url = 'https://clay.now/?import=https%3A%2F%2Fwww.cinenerdle.app%2F'
WHERE slug = 'cine2nerdle' AND play_url = 'https://www.cinenerdle2.app/';
