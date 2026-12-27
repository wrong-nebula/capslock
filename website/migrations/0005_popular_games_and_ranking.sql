-- CAPSLOCK Cross-Platform Popular Games + Internal Popularity Ranking
-- Adds top popular titles across Spawn, Web/.io, Poki, CrazyGames, NYT, and global portals,
-- deduplicates 8 redundant itch.io entries, and adds an internal popularity_score column
-- used strictly for ranking order (never displayed as a metric in the UI).

ALTER TABLE games ADD COLUMN popularity_score REAL NOT NULL DEFAULT 60.0;

CREATE INDEX IF NOT EXISTS idx_games_popularity ON games(visibility, popularity_score DESC, updated_at DESC);

-- Deduplicate 8 duplicate itch.io slugs from initial seed
DELETE FROM games WHERE slug IN (
  'friday-night-funkin-ninja-muffin24',
  'vampire-survivors-poncle',
  'dragonsweeper-danielben',
  'sort-the-court-graebor',
  'moss-moss-noelcody',
  'novena-haraiva',
  'adventures-with-anxiety-ncase',
  'die-in-the-dungeon-classic-alarts'
);

DELETE FROM game_embeddings WHERE slug IN (
  'friday-night-funkin-ninja-muffin24',
  'vampire-survivors-poncle',
  'dragonsweeper-danielben',
  'sort-the-court-graebor',
  'moss-moss-noelcody',
  'novena-haraiva',
  'adventures-with-anxiety-ncase',
  'die-in-the-dungeon-classic-alarts'
);

-- Insert top Spawn (spawn.co) & global web/.io/portal popular games
INSERT INTO games (
  slug, title, tagline, author_handle, source_kind, play_url, remix_url,
  thumbnail_url, manifest_json, tags_json, has_daily_seed, has_live_controls,
  visibility, popularity_score, created_at, updated_at
) VALUES
-- === TOP SPAWN.CO HITS ===
(
  'earth-modded',
  'earth (modded)',
  'Wander the real planet street by street, race six-car Earth GT circuits, or surf world breaks with friends on Spawn.',
  'spawn',
  'url',
  'https://www.spawn.co/@spawn/earth-modded',
  'https://clay.now/?import=https%3A%2F%2Fwww.spawn.co%2F%40spawn%2Fearth-modded',
  'https://www.spawn.co/api/og/box?owner=spawn&game=earth-modded&pic=face&k=jm5xbu',
  NULL,
  '["spawn","sandbox","open-world","racing","multiplayer","3d","exploration"]',
  1, 0, 'public', 98.7, 1798250000000, 1798250000000
),
(
  'underground-warfare-2',
  'underground warfare 2',
  'Fast warehouse arena brawler and shooter on Spawn with custom finishers, online lobbies, and bot matches.',
  'retro',
  'url',
  'https://www.spawn.co/@retro/underground-warfare',
  'https://clay.now/?import=https%3A%2F%2Fwww.spawn.co%2F%40retro%2Funderground-warfare',
  'https://www.spawn.co/api/og/box?owner=retro&game=underground-warfare&pic=face&k=jretnz',
  NULL,
  '["spawn","shooter","arena","brawler","multiplayer","action"]',
  1, 0, 'public', 97.0, 1798249000000, 1798249000000
),
(
  'aftershock',
  'Aftershock',
  'High-intensity 3D browser action survival built on Spawn with instant squad drop-in.',
  'mattshumer',
  'url',
  'https://www.spawn.co/@mattshumer/aftershock',
  'https://clay.now/?import=https%3A%2F%2Fwww.spawn.co%2F%40mattshumer%2Faftershock',
  'https://www.spawn.co/api/og/box?owner=mattshumer&game=aftershock&pic=face&k=um8z1s',
  NULL,
  '["spawn","action","shooter","survival","3d","multiplayer"]',
  1, 0, 'public', 94.8, 1798248000000, 1798248000000
),
(
  'streamer-brawl',
  'Streamer Brawl',
  'Chaotic multiplayer arena brawler on Spawn built for quick squad rounds and instant rematches.',
  'hitbox',
  'url',
  'https://www.spawn.co/@hitbox/streamer-brawl',
  'https://clay.now/?import=https%3A%2F%2Fwww.spawn.co%2F%40hitbox%2Fstreamer-brawl',
  'https://www.spawn.co/api/og/box?owner=hitbox&game=streamer-brawl&pic=face&k=1c3blq5',
  NULL,
  '["spawn","brawler","party","multiplayer","action","arena"]',
  1, 0, 'public', 92.7, 1798247000000, 1798247000000
),
(
  'offpulse',
  'OFFPULSE',
  'Chain wall runs, slides, and mid-air kicks across rooftops, frozen courts, and hanging gardens with world-record ghosts.',
  'chucky',
  'url',
  'https://www.spawn.co/@chucky/offpulse',
  'https://clay.now/?import=https%3A%2F%2Fwww.spawn.co%2F%40chucky%2Foffpulse',
  'https://www.spawn.co/api/og/box?owner=chucky&game=offpulse&pic=face&k=fvi6kg',
  NULL,
  '["spawn","parkour","platformer","racing","speedrun","3d"]',
  1, 0, 'public', 84.7, 1798246000000, 1798246000000
),
(
  'escape-from-stranglethorn',
  'Escape from Stranglethorn',
  'Extraction survival adventure on Spawn with jungle raids, loot runs, and squad extraction points.',
  'izkimar',
  'url',
  'https://www.spawn.co/@izkimar/escape-from-stranglethorn',
  'https://clay.now/?import=https%3A%2F%2Fwww.spawn.co%2F%40izkimar%2Fescape-from-stranglethorn',
  'https://www.spawn.co/api/og/box?owner=izkimar&game=escape-from-stranglethorn&pic=face&k=1ugyrmw',
  NULL,
  '["spawn","extraction","survival","adventure","action","multiplayer"]',
  1, 0, 'public', 84.1, 1798245000000, 1798245000000
),
(
  'glint',
  'GLINT',
  'Fast tactical brick-style arena FPS on Spawn with Shard Cashout, TDM, FFA, Gun Game, and Ranked queues.',
  'fracture',
  'url',
  'https://www.spawn.co/@fracture/glint',
  'https://clay.now/?import=https%3A%2F%2Fwww.spawn.co%2F%40fracture%2Fglint',
  'https://www.spawn.co/api/og/box?owner=fracture&game=glint&pic=face&k=tb6syq',
  NULL,
  '["spawn","fps","shooter","multiplayer","competitive","action"]',
  1, 0, 'public', 80.2, 1798244000000, 1798244000000
),
(
  'fernlight-2',
  'Fernlight 2',
  'Guide a small fern in search of sunlight through living-light physics puzzles from forest floor to cosmos.',
  'jure',
  'url',
  'https://www.spawn.co/@jure/fernlight-2',
  'https://clay.now/?import=https%3A%2F%2Fwww.spawn.co%2F%40jure%2Ffernlight-2',
  'https://www.spawn.co/api/og/box?owner=jure&game=fernlight-2&pic=face&k=1qnbbqi',
  NULL,
  '["spawn","puzzle","physics","cozy","atmospheric","indie"]',
  1, 0, 'public', 79.9, 1798243000000, 1798243000000
),
(
  'wings-of-alvera',
  'Wings of Alvera',
  'Arcade aerial dogfighter on Spawn where you and your wingman face enemy squadrons and airborne superweapons.',
  'enfeul',
  'url',
  'https://www.spawn.co/@enfeul/wings-of-alvera',
  'https://clay.now/?import=https%3A%2F%2Fwww.spawn.co%2F%40enfeul%2Fwings-of-alvera',
  'https://www.spawn.co/api/og/box?owner=enfeul&game=wings-of-alvera&pic=face&k=1pqfomk',
  NULL,
  '["spawn","flight","dogfight","arcade","action","3d"]',
  1, 0, 'public', 79.6, 1798242000000, 1798242000000
),
(
  'call-of-paint',
  'Call of Paint',
  'Fast multiplayer paintball arena shooter built on Spawn with instant match links and team battles.',
  'maine',
  'url',
  'https://www.spawn.co/@maine/call-of-paint',
  'https://clay.now/?import=https%3A%2F%2Fwww.spawn.co%2F%40maine%2Fcall-of-paint',
  'https://www.spawn.co/api/og/box?owner=maine&game=call-of-paint&pic=face&k=vj15zw',
  NULL,
  '["spawn","fps","shooter","paintball","multiplayer","arcade"]',
  1, 0, 'public', 79.3, 1798241000000, 1798241000000
),

-- === GLOBAL BROWSER / .IO / PORTAL BLOCKBUSTERS ===
(
  'chess-com',
  'Chess.com',
  'Play bullet, blitz, rapid, and daily chess online against players worldwide or adaptive bots.',
  'chesscom',
  'url',
  'https://www.chess.com/play/online',
  'https://clay.now/?import=https%3A%2F%2Fwww.chess.com%2Fplay%2Fonline',
  NULL,
  NULL,
  '["chess","strategy","board","multiplayer","competitive","classic"]',
  1, 0, 'public', 99.8, 1798240000000, 1798240000000
),
(
  'wordle',
  'Wordle',
  'Guess the hidden five-letter word in six tries with a shared global daily seed.',
  'nytimes',
  'url',
  'https://www.nytimes.com/games/wordle/index.html',
  'https://clay.now/?import=https%3A%2F%2Fwww.nytimes.com%2Fgames%2Fwordle%2Findex.html',
  'https://www.nytimes.com/games-assets/v2/assets/wordle/wordle_og_1200x630.png',
  NULL,
  '["word","puzzle","daily","daily-seed","casual","cozy"]',
  1, 0, 'public', 99.5, 1798239000000, 1798239000000
),
(
  'subway-surfers-web',
  'Subway Surfers',
  'Endless high-speed rail runner in the browser with hoverboards, coin lines, and instant restarts.',
  'sybo',
  'url',
  'https://poki.com/en/g/subway-surfers',
  'https://clay.now/?import=https%3A%2F%2Fpoki.com%2Fen%2Fg%2Fsubway-surfers',
  'https://img.poki-cdn.com/cdn-cgi/image/q=78,scq=50,width=1200,height=1200,fit=cover,f=png/51546e43d8d4e544f5a4fa0341d958d3/subway-surfers-logo.png',
  NULL,
  '["runner","arcade","endless","action","casual","3d"]',
  1, 0, 'public', 99.0, 1798238000000, 1798238000000
),
(
  'geoguessr',
  'GeoGuessr',
  'Drop onto a street anywhere on Earth and pinpoint your location on the map solo or in squad duels.',
  'geoguessr',
  'url',
  'https://www.geoguessr.com/',
  'https://clay.now/?import=https%3A%2F%2Fwww.geoguessr.com%2F',
  'https://www.geoguessr.com/images/plain/media/sha256/0b7a24974948549a2fca3e5c617bb34c42bd6fa87a9d9795e14588b273683b4c.webp',
  NULL,
  '["geography","trivia","multiplayer","daily","party","exploration"]',
  1, 0, 'public', 97.6, 1798237000000, 1798237000000
),
(
  'bloxd-io',
  'Bloxd.io',
  'Multiplayer voxel sandbox in the browser featuring BedWars, parkour courses, survival worlds, and creative building.',
  'arthur',
  'url',
  'https://bloxd.io/',
  'https://clay.now/?import=https%3A%2F%2Fbloxd.io%2F',
  'https://bloxd.io/textures/miscImages/bloxd_io_free_online_games.jpg',
  NULL,
  '["voxel","sandbox","multiplayer","parkour","survival","3d","io"]',
  1, 0, 'public', 97.3, 1798236000000, 1798236000000
),
(
  'minefun-io',
  'MineFun.io',
  'Fast multiplayer block sandbox with parkour obbies, BedWars arenas, hide-and-seek, and house building.',
  'vectaria',
  'url',
  'https://minefun.io/',
  'https://clay.now/?import=https%3A%2F%2Fminefun.io%2F',
  'https://minefun.io/preview-og.webp',
  NULL,
  '["voxel","sandbox","multiplayer","parkour","party","3d","io"]',
  1, 0, 'public', 96.7, 1798235000000, 1798235000000
),
(
  'pokemon-showdown',
  'Pokemon Showdown',
  'Instant competitive monster-battling simulator with full team builder, random battles, and ranked ladders.',
  'smogon',
  'url',
  'https://play.pokemonshowdown.com/',
  'https://clay.now/?import=https%3A%2F%2Fplay.pokemonshowdown.com%2F',
  NULL,
  NULL,
  '["strategy","rpg","turn-based","multiplayer","competitive"]',
  1, 0, 'public', 96.4, 1798234000000, 1798234000000
),
(
  'colonist-io',
  'Colonist.io',
  'Play classic hexagonal island resource trading and settlement strategy online with friends or ranked lobbies.',
  'colonist',
  'url',
  'https://colonist.io/',
  'https://clay.now/?import=https%3A%2F%2Fcolonist.io%2F',
  'https://cdn.colonist.io/dist/assets/square_logo_mobile.3cb79861ce292c48d8bb.png',
  NULL,
  '["board","strategy","multiplayer","party","trading","io"]',
  1, 0, 'public', 92.4, 1798233000000, 1798233000000
),
(
  'level-devil',
  'Level Devil',
  'Deceptively simple precision platformer packed with sudden floor traps, shifting spikes, and troll physics.',
  'unept',
  'url',
  'https://poki.com/en/g/level-devil',
  'https://clay.now/?import=https%3A%2F%2Fpoki.com%2Fen%2Fg%2Flevel-devil',
  'https://img.poki-cdn.com/cdn-cgi/image/q=78,scq=50,width=1200,height=1200,fit=cover,f=png/701e10b108ed7a0c68c738c46c9a705a/level-devil-logo.png',
  NULL,
  '["platformer","precision","arcade","indie","funny"]',
  1, 0, 'public', 91.2, 1798232000000, 1798232000000
),
(
  'drive-mad',
  'Drive Mad',
  'Physics-driven off-road stunt driving across wobbling bridges, giant ramps, and collapsing tracks.',
  'fancade',
  'url',
  'https://poki.com/en/g/drive-mad',
  'https://clay.now/?import=https%3A%2F%2Fpoki.com%2Fen%2Fg%2Fdrive-mad',
  'https://img.poki-cdn.com/cdn-cgi/image/q=78,scq=50,width=1200,height=1200,fit=cover,f=png/f77bf573a4c89034a3f7d0b6e6f3ef68/drive-mad-logo.png',
  NULL,
  '["driving","racing","physics","arcade","stunts"]',
  1, 0, 'public', 90.9, 1798231000000, 1798231000000
),
(
  'stickman-hook',
  'Stickman Hook',
  'One-button physics grapple swinging across bouncy pads and aerial hoops to the finish line.',
  'madbox',
  'url',
  'https://poki.com/en/g/stickman-hook',
  'https://clay.now/?import=https%3A%2F%2Fpoki.com%2Fen%2Fg%2Fstickman-hook',
  'https://img.poki-cdn.com/cdn-cgi/image/q=78,scq=50,width=1200,height=1200,fit=cover,f=png/fdc69999386ff8b61b0f1f980bf62aa0/stickman-hook-logo.png',
  NULL,
  '["physics","grapple","arcade","swing","casual"]',
  1, 0, 'public', 90.6, 1798230000000, 1798230000000
),
(
  'moto-x3m',
  'Moto X3M',
  'Fast 2D dirt-bike stunt trials with explosive obstacles, loop-de-loops, and tight time-trial medals.',
  'madpuffers',
  'url',
  'https://poki.com/en/g/moto-x3m',
  'https://clay.now/?import=https%3A%2F%2Fpoki.com%2Fen%2Fg%2Fmoto-x3m',
  'https://img.poki-cdn.com/cdn-cgi/image/q=78,scq=50,width=1200,height=1200,fit=cover,f=png/2c6d5a46cdbceada277c870ce1c389ee/moto-x3m-logo.jpg',
  NULL,
  '["racing","driving","stunts","arcade","physics","speedrun"]',
  1, 0, 'public', 90.3, 1798229000000, 1798229000000
),
(
  'worldguessr',
  'WorldGuessr',
  'Free unlimited Street View geography guessing with instant multiplayer party rooms and global duels.',
  'worldguessr',
  'url',
  'https://www.worldguessr.com/',
  'https://clay.now/?import=https%3A%2F%2Fwww.worldguessr.com%2F',
  'https://www.worldguessr.com/worldguessr-1200x630.png',
  NULL,
  '["geography","multiplayer","party","trivia","free"]',
  1, 0, 'public', 89.1, 1798228000000, 1798228000000
),
(
  'haxball',
  'HaxBall',
  'Real-time 2D physics soccer and air-hockey multiplayer with zero-lag custom rooms and league play.',
  'basro',
  'url',
  'https://www.haxball.com/',
  'https://clay.now/?import=https%3A%2F%2Fwww.haxball.com%2F',
  NULL,
  NULL,
  '["sports","soccer","multiplayer","physics","competitive","party"]',
  1, 0, 'public', 88.8, 1798227000000, 1798227000000
),
(
  'connections',
  'NYT Connections',
  'Sort sixteen words into four hidden categories with four mistakes allowed on the daily board.',
  'nytimes',
  'url',
  'https://www.nytimes.com/games/connections',
  'https://clay.now/?import=https%3A%2F%2Fwww.nytimes.com%2Fgames%2Fconnections',
  'https://www.nytimes.com/games-assets/v2/assets/connections/NYT-Connections-og-image.png',
  NULL,
  '["word","puzzle","daily","daily-seed","casual","cozy"]',
  1, 0, 'public', 87.9, 1798226000000, 1798226000000
),
(
  'drift-hunters',
  'Drift Hunters',
  '3D WebGL drift simulator with tunable cars, custom brake balance, and ten canyon and city circuits.',
  'studionum43',
  'url',
  'https://www.crazygames.com/game/drift-hunters',
  'https://clay.now/?import=https%3A%2F%2Fwww.crazygames.com%2Fgame%2Fdrift-hunters',
  'https://imgs.crazygames.com/games/drift-hunters/cover-1656950639575.png?metadata=none&quality=100&width=1200&height=630&fit=crop',
  NULL,
  '["driving","racing","drift","3d","webgl","cars"]',
  1, 0, 'public', 87.6, 1798225000000, 1798225000000
),
(
  'ragdoll-archers',
  'Ragdoll Archers',
  'Physics stickman bow duels with trick arrows, headshots, boss waves, and two-player couch battles.',
  'ericetto',
  'url',
  'https://www.crazygames.com/game/ragdoll-archers',
  'https://clay.now/?import=https%3A%2F%2Fwww.crazygames.com%2Fgame%2Fragdoll-archers',
  'https://imgs.crazygames.com/ragdoll-archers_16x9/20250926080758/ragdoll-archers_16x9-cover?metadata=none&quality=100&width=1200&height=630&fit=crop',
  NULL,
  '["action","archery","physics","multiplayer","arcade"]',
  1, 0, 'public', 87.3, 1798224000000, 1798224000000
),
(
  'venge-io',
  'Venge.io',
  'Objective-based 3D WebGL hero shooter in the browser with custom maps, ability cards, and fast lobbies.',
  'onrush',
  'url',
  'https://venge.io/',
  'https://clay.now/?import=https%3A%2F%2Fvenge.io%2F',
  'https://venge.io/thumbnail.jpg',
  NULL,
  '["fps","shooter","multiplayer","3d","webgl","io","action"]',
  1, 0, 'public', 87.0, 1798223000000, 1798223000000
),
(
  'forge-of-empires',
  'Forge of Empires',
  'Long-form browser strategy city builder guiding your settlement from the Stone Age to space colonies.',
  'innogames',
  'url',
  'https://forgeofempires.com/',
  'https://clay.now/?import=https%3A%2F%2Fforgeofempires.com%2F',
  NULL,
  NULL,
  '["strategy","city-builder","simulation","multiplayer"]',
  0, 0, 'public', 86.7, 1798222000000, 1798222000000
),
(
  'minesweeper-online',
  'Minesweeper Online',
  'Competitive modern Minesweeper with no-guess mode, arena rankings, quests, and instant daily boards.',
  'minesweeper',
  'url',
  'https://minesweeper.online/',
  'https://clay.now/?import=https%3A%2F%2Fminesweeper.online%2F',
  'https://minesweeper.online/img/og_image.png',
  NULL,
  '["puzzle","classic","daily","competitive","strategy"]',
  1, 0, 'public', 85.0, 1798221000000, 1798221000000
),
(
  'suroi-io',
  'Suroi.io',
  'Open-source 2D top-down battle royale inspired by surviv.io with fast looting, squads, and rotating events.',
  'hasanger',
  'url',
  'https://suroi.io/',
  'https://clay.now/?import=https%3A%2F%2Fsuroi.io%2F',
  'https://suroi.io/img/backgrounds/embed_background.png',
  NULL,
  '["battle-royale","shooter","multiplayer","io","action","2d"]',
  1, 0, 'public', 83.8, 1798220000000, 1798220000000
),
(
  'ev-io',
  'ev.io',
  'Futuristic Halo-inspired browser FPS with triple jumps, teleport abilities, and instant arena matchmaking.',
  'addictinggames',
  'url',
  'https://ev.io/',
  'https://clay.now/?import=https%3A%2F%2Fev.io%2F',
  'https://ev.io/themes/ev/images/ev-io-og-image.png',
  NULL,
  '["fps","shooter","multiplayer","sci-fi","3d","io"]',
  1, 0, 'public', 83.5, 1798219000000, 1798219000000
),
(
  'kirka-io',
  'Kirka.io',
  'Crisp voxel multiplayer FPS with rapid movement, parkour servers, and zero-install ranked queues.',
  'kirka',
  'url',
  'https://kirka.io/',
  'https://clay.now/?import=https%3A%2F%2Fkirka.io%2F',
  NULL,
  NULL,
  '["fps","shooter","voxel","multiplayer","3d","io"]',
  1, 0, 'public', 83.2, 1798218000000, 1798218000000
),
(
  'voxiom-io',
  'Voxiom.io',
  'Destructible voxel battle royale and capture-the-gems FPS with terrain digging and weapon crafting.',
  'voxiom',
  'url',
  'https://voxiom.io/',
  'https://clay.now/?import=https%3A%2F%2Fvoxiom.io%2F',
  NULL,
  NULL,
  '["fps","voxel","battle-royale","multiplayer","crafting","io"]',
  1, 0, 'public', 82.9, 1798217000000, 1798217000000
),
(
  'sandtris',
  'Sandtris',
  'Falling-sand twist on classic block stacking where every piece crumbles into simulated colored grains.',
  'sandtris',
  'url',
  'https://sandtris.com/',
  'https://clay.now/?import=https%3A%2F%2Fsandtris.com%2F',
  NULL,
  NULL,
  '["puzzle","physics","sandbox","arcade","tetris","cozy"]',
  1, 0, 'public', 82.6, 1798216000000, 1798216000000
),
(
  'fallen-london',
  'Fallen London',
  'Rich gothic narrative browser RPG set in a subterranean Victorian city full of mysteries and factions.',
  'failbetter',
  'url',
  'https://www.fallenlondon.com/',
  'https://clay.now/?import=https%3A%2F%2Fwww.fallenlondon.com%2F',
  NULL,
  NULL,
  '["rpg","narrative","story","adventure","indie"]',
  0, 0, 'public', 81.1, 1798215000000, 1798215000000
),
(
  'territorial-io',
  'Territorial.io',
  'Massive real-time map conquest game pitting hundreds of players against each other in five-minute wars.',
  'davidtschacher',
  'url',
  'https://territorial.io/',
  'https://clay.now/?import=https%3A%2F%2Fterritorial.io%2F',
  NULL,
  NULL,
  '["strategy","multiplayer","map","io","competitive"]',
  1, 0, 'public', 79.0, 1798214000000, 1798214000000
),
(
  'globle',
  'Globle',
  'Daily mystery country geography puzzle that colors the spinning 3D globe warmer as your guesses get closer.',
  'the-abe-train',
  'url',
  'https://globle-game.com/',
  'https://clay.now/?import=https%3A%2F%2Fgloble-game.com%2F',
  'https://globle-game.com/globle-preview.png',
  NULL,
  '["geography","puzzle","daily","daily-seed","cozy"]',
  1, 0, 'public', 78.7, 1798213000000, 1798213000000
)
ON CONFLICT(slug) DO UPDATE SET
  title = excluded.title,
  tagline = excluded.tagline,
  play_url = excluded.play_url,
  thumbnail_url = COALESCE(excluded.thumbnail_url, games.thumbnail_url),
  tags_json = excluded.tags_json,
  popularity_score = excluded.popularity_score,
  updated_at = excluded.updated_at;

-- Apply calibrated cross-platform popularity scores to existing D1 catalog
UPDATE games SET popularity_score = 98.4 WHERE slug = 'low-sun';
UPDATE games SET popularity_score = 98.2 WHERE slug = 'swingverse';
UPDATE games SET popularity_score = 97.9 WHERE slug = 'lichess';
UPDATE games SET popularity_score = 96.1 WHERE slug = 'slow-roads';
UPDATE games SET popularity_score = 95.8 WHERE slug = 'tetrio';
UPDATE games SET popularity_score = 95.2 WHERE slug = 'polytrack';
UPDATE games SET popularity_score = 94.5 WHERE slug = 'infinite-craft';
UPDATE games SET popularity_score = 94.2 WHERE slug = 'gartic-phone';
UPDATE games SET popularity_score = 93.9 WHERE slug = 'skribbl';
UPDATE games SET popularity_score = 93.6 WHERE slug = 'cookie-clicker';
UPDATE games SET popularity_score = 93.3 WHERE slug = 'friday-night-funkin';
UPDATE games SET popularity_score = 93.0 WHERE slug = 'vampire-survivors';
UPDATE games SET popularity_score = 91.8 WHERE slug = 'shell-shockers';
UPDATE games SET popularity_score = 91.5 WHERE slug = 'krunker';
UPDATE games SET popularity_score = 90.0 WHERE slug = 'agar';
UPDATE games SET popularity_score = 89.7 WHERE slug = 'slither';
UPDATE games SET popularity_score = 89.4 WHERE slug = 'codenames';
UPDATE games SET popularity_score = 88.2 WHERE slug = 'smash-karts';
UPDATE games SET popularity_score = 86.4 WHERE slug = 'stimulation-clicker';
UPDATE games SET popularity_score = 86.1 WHERE slug = '2048';
UPDATE games SET popularity_score = 85.6 WHERE slug = 'diep';
UPDATE games SET popularity_score = 85.3 WHERE slug = 'deadshot';
UPDATE games SET popularity_score = 82.3 WHERE slug = 'we-become-what-we-behold';
UPDATE games SET popularity_score = 82.0 WHERE slug = 'celeste-classic';
UPDATE games SET popularity_score = 81.7 WHERE slug = 'a-dark-room';
UPDATE games SET popularity_score = 81.4 WHERE slug = 'universal-paperclips';
UPDATE games SET popularity_score = 80.8 WHERE slug = 'townscaper-web';
UPDATE games SET popularity_score = 80.5 WHERE slug = 'bruno-simon';
UPDATE games SET popularity_score = 78.4 WHERE slug = 'password-game';
UPDATE games SET popularity_score = 78.1 WHERE slug = 'little-alchemy-2';
UPDATE games SET popularity_score = 77.8 WHERE slug = 'quick-draw';
UPDATE games SET popularity_score = 77.5 WHERE slug = 'suika-web';
UPDATE games SET popularity_score = 77.2 WHERE slug = 'jstris';
UPDATE games SET popularity_score = 76.9 WHERE slug = 'florr';
UPDATE games SET popularity_score = 76.6 WHERE slug = 'geofs';
UPDATE games SET popularity_score = 76.3 WHERE slug = 'a-dance-of-fire-and-ice';
UPDATE games SET popularity_score = 76.0 WHERE slug = 'backpack-hero';
UPDATE games SET popularity_score = 75.7 WHERE slug = 'sort-the-court';
UPDATE games SET popularity_score = 75.4 WHERE slug = 'sandspiel';
UPDATE games SET popularity_score = 75.1 WHERE slug = 'drift-boss';
UPDATE games SET popularity_score = 74.8 WHERE slug = 'spelunky-html5';
UPDATE games SET popularity_score = 74.5 WHERE slug = 'hexgl';
UPDATE games SET popularity_score = 74.2 WHERE slug = 'dragonsweeper';
UPDATE games SET popularity_score = 73.5 WHERE slug = 'coastal-world';
UPDATE games SET popularity_score = 73.2 WHERE slug = 'lusion-labs';
UPDATE games SET popularity_score = 72.8 WHERE slug = 'geotastic';
UPDATE games SET popularity_score = 72.4 WHERE slug = 'celeste-pico8';
UPDATE games SET popularity_score = 72.0 WHERE slug = 'hextris';
UPDATE games SET popularity_score = 71.5 WHERE slug = 'slipways-classic';
UPDATE games SET popularity_score = 71.0 WHERE slug = 'baba-make-level';
UPDATE games SET popularity_score = 70.5 WHERE slug = 'die-in-the-dungeon-classic';
UPDATE games SET popularity_score = 70.0 WHERE slug = 'goodboy-galaxy-demo';
UPDATE games SET popularity_score = 69.5 WHERE slug = 'adventures-with-anxiety';
UPDATE games SET popularity_score = 69.0 WHERE slug = 'combo-pool';
UPDATE games SET popularity_score = 68.5 WHERE slug = 'donsol';
UPDATE games SET popularity_score = 68.0 WHERE slug = 'last-seen-online';
UPDATE games SET popularity_score = 67.5 WHERE slug = 'type-help';
UPDATE games SET popularity_score = 67.0 WHERE slug = 'exhibit-of-sorrows';
UPDATE games SET popularity_score = 66.5 WHERE slug = 'six-cats-under';
UPDATE games SET popularity_score = 66.0 WHERE slug = 'purrgatory';
UPDATE games SET popularity_score = 65.5 WHERE slug = 'her-tears-were-my-light';
UPDATE games SET popularity_score = 65.0 WHERE slug = 'moss-moss';
UPDATE games SET popularity_score = 64.5 WHERE slug = 'novena';
