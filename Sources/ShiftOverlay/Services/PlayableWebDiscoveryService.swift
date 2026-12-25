import Foundation

/// Cross-platform Playable-Web Discovery service (#4) spanning
/// clay.now, spawn.co, opengame.io, astrocade.com, remix.gg, and local demos.
struct PlayableWebDiscoveryService: Sendable {
    var userWorldsFileURL: URL {
        CapslockPaths.file("worlds.json")
    }

    var customFeedsFileURL: URL {
        CapslockPaths.file("feeds.json")
    }

    func loadCatalog(localDemoURL: URL) -> [PlayableWebEntry] {
        let pinned = loadUserPinned()
        let curated = Self.curatedEntries(localDemoURL: localDemoURL)
        return pinned + curated
    }

    func fetchRemoteFeeds() async -> [PlayableWebEntry] {
        var fetched: [PlayableWebEntry] = []

        // 1. User-configured custom JSON feeds (~/.config/shift/feeds.json)
        if let data = try? Data(contentsOf: customFeedsFileURL),
           let feedURLs = try? JSONDecoder().decode([String].self, from: data) {
            for rawURL in feedURLs {
                guard let url = URL(string: rawURL) else { continue }
                var req = URLRequest(url: url)
                req.timeoutInterval = 2.5
                if let (respData, _) = try? await URLSession.shared.data(for: req),
                   let entries = try? JSONDecoder().decode([PlayableWebEntry].self, from: respData) {
                    fetched.append(contentsOf: entries)
                }
            }
        }

        // 2. Unified CAPSLOCK + Clay live feed + itch.io HTML5 + Hugging Face Spaces in parallel
        async let capslockUnified = fetchCapslockUnifiedFeed(limit: 16)
        async let itchLive = fetchLiveItchHTML5Games(limit: 4)
        async let hfLive = fetchLiveHFGameSpaces(limit: 4)
        fetched.append(contentsOf: await capslockUnified)
        fetched.append(contentsOf: await itchLive)
        fetched.append(contentsOf: await hfLive)

        return fetched
    }

    private func fetchCapslockUnifiedFeed(limit: Int) async -> [PlayableWebEntry] {
        struct FeedEnvelope: Decodable {
            let games: [FeedGameDTO]?
        }
        struct FeedGameDTO: Decodable {
            let id: String?
            let slug: String
            let title: String
            let tagline: String?
            let authorHandle: String?
            let sourceKind: String?
            let platform: String?
            let genre: String?
            let playUrl: String
            let thumbnailUrl: String?
            let hasDailySeed: Bool?
            let hasLiveControls: Bool?
            let tags: [String]?
        }

        let endpoints = [
            "https://capslock.run/api/v1/feed?limit=\(limit)",
            "https://clay.wrong.systems/api/v1/capslock/feed?limit=\(min(limit, 12))"
        ]

        for rawURL in endpoints {
            guard let url = URL(string: rawURL) else { continue }
            var req = URLRequest(url: url)
            req.timeoutInterval = 3.5
            req.setValue("CAPSLOCK-macOS/0.2", forHTTPHeaderField: "User-Agent")

            guard let (data, resp) = try? await URLSession.shared.data(for: req),
                  let http = resp as? HTTPURLResponse,
                  (200..<300).contains(http.statusCode),
                  let envelope = try? JSONDecoder().decode(FeedEnvelope.self, from: data),
                  let games = envelope.games,
                  !games.isEmpty else {
                continue
            }

            return games.map { g in
                let inferredPlatform = Self.inferPlatform(from: g.playUrl)
                let platform: WebGamePlatform = (g.sourceKind == "clay" || g.platform == "clay")
                    ? .clay
                    : inferredPlatform
                let authorTag = g.authorHandle.map { "@\($0)" } ?? "community"
                let liveNote = (g.hasLiveControls ?? false) ? " · CAPSLOCK Live Sliders" : ""
                let subtitle = {
                    if let t = g.tagline, !t.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        return "\(t) · \(authorTag)\(liveNote)"
                    }
                    return "Published by \(authorTag)\(liveNote)"
                }()

                return PlayableWebEntry(
                    id: g.id ?? "registry-\(g.slug)",
                    title: g.title,
                    subtitle: subtitle,
                    platform: platform,
                    genre: g.genre ?? (platform == .clay ? "WebGPU · Clay" : "Hosted Web · CAPSLOCK"),
                    urlString: g.playUrl,
                    hasDailySeed: g.hasDailySeed ?? true,
                    activePlayers: (g.hasLiveControls ?? false) ? 28 : 16,
                    isUserPinned: false,
                    tags: g.tags ?? ["webgpu", "daily-seed"],
                    sessionMinutes: 6,
                    juiceScore: (g.hasLiveControls ?? false) ? 94 : 88,
                    isMultiplayer: true,
                    isCreative: platform == .clay,
                    thumbnailURL: g.thumbnailUrl
                )
            }
        }
        return []
    }

    static func todayUTCDateString() -> String {
        let fmt = DateFormatter()
        fmt.calendar = Calendar(identifier: .gregorian)
        fmt.locale = Locale(identifier: "en_US_POSIX")
        fmt.timeZone = TimeZone(secondsFromGMT: 0)
        fmt.dateFormat = "yyyy-MM-dd"
        return fmt.string(from: Date())
    }

    /// Deterministic base64url seed token compatible with Clay's `/?exp=<slug>&seed=<base64url>`.
    static func buildDailySeedToken(slug: String, dateString: String? = nil) -> String {
        let day = dateString ?? todayUTCDateString()
        let cleanSlug = slug.lowercased().replacingOccurrences(of: "[^a-z0-9-]+", with: "-", options: .regularExpression)
        let json = "{\"v\":1,\"source\":\"capslock\",\"slug\":\"\(cleanSlug)\",\"date\":\"\(day)\"}"
        return Data(json.utf8)
            .base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    /// Returns a deterministic daily-seed launch URL for Ghost Races across Clay & external web games.
    static func buildDailySeedURL(for urlString: String, slug: String, dateString: String? = nil) -> URL? {
        guard var comps = URLComponents(string: urlString) else { return nil }
        let day = dateString ?? todayUTCDateString()
        let host = (comps.host ?? "").lowercased()
        var items = comps.queryItems ?? []
        items.removeAll { $0.name == "seed" || $0.name == "capslock" }
        if host.contains("clay.now") || host.contains("clay.wrong.systems") {
            let expSlug = items.first(where: { $0.name == "exp" })?.value ?? slug
            items.append(URLQueryItem(name: "seed", value: buildDailySeedToken(slug: expSlug, dateString: day)))
            items.append(URLQueryItem(name: "capslock", value: "1"))
        } else {
            items.append(URLQueryItem(name: "seed", value: day))
        }
        comps.queryItems = items
        return comps.url
    }

    /// Two-way growth flywheel: opens Clay worlds for remixing, or imports external web games into Clay to add Code -> Controls sliders.
    static func buildClayRemixURL(for urlString: String, slug: String) -> URL? {
        if let comps = URLComponents(string: urlString),
           let host = comps.host?.lowercased(),
           (host.contains("clay.now") || host.contains("clay.wrong.systems")) {
            let expSlug = comps.queryItems?.first(where: { $0.name == "exp" })?.value ?? slug
            var remix = URLComponents(string: "https://clay.now/")
            remix?.queryItems = [URLQueryItem(name: "exp", value: expSlug)]
            return remix?.url
        }
        var importComps = URLComponents(string: "https://clay.now/")
        importComps?.queryItems = [URLQueryItem(name: "import", value: urlString)]
        return importComps?.url
    }

    private func fetchLiveItchHTML5Games(limit: Int) async -> [PlayableWebEntry] {
        guard let url = URL(string: "https://itch.io/games/featured/platform-web.xml") else { return [] }
        var req = URLRequest(url: url)
        req.timeoutInterval = 3.5
        req.setValue("SHIFT-Overlay-macOS", forHTTPHeaderField: "User-Agent")

        guard let (data, resp) = try? await URLSession.shared.data(for: req),
              let http = resp as? HTTPURLResponse,
              (200..<300).contains(http.statusCode),
              let xml = String(data: data, encoding: .utf8) else {
            return []
        }

        let itemBlocks = xml.components(separatedBy: "<item>").dropFirst()
        var results: [PlayableWebEntry] = []
        for block in itemBlocks.prefix(limit) {
            guard let title = extractXMLTag("plainTitle", from: block) ?? extractXMLTag("title", from: block),
                  let link = extractXMLTag("link", from: block) else { continue }
            let thumb = extractImgSrc(from: block)
            let cleanTitle = title.replacingOccurrences(of: "&amp;", with: "&")
                .replacingOccurrences(of: "&#39;", with: "'")
                .replacingOccurrences(of: "&quot;", with: "\"")

            results.append(
                PlayableWebEntry(
                    id: "itch-live-\(abs(link.hashValue))",
                    title: cleanTitle,
                    subtitle: "Live featured HTML5 web game on itch.io · Chrome App Mode",
                    platform: .itch,
                    genre: "Indie · HTML5",
                    urlString: link,
                    hasDailySeed: false,
                    activePlayers: 42,
                    isUserPinned: false,
                    tags: ["indie", "arcade", "quick"],
                    sessionMinutes: 10,
                    juiceScore: 86,
                    isMultiplayer: false,
                    isCreative: false,
                    thumbnailURL: thumb
                )
            )
        }
        return results
    }

    private func fetchLiveHFGameSpaces(limit: Int) async -> [PlayableWebEntry] {
        struct HFSpaceDTO: Decodable {
            let id: String
            let likes: Int?
            let sdk: String?
        }

        guard let url = URL(string: "https://huggingface.co/api/spaces?search=3d%20game&sort=likes&direction=-1&limit=\(limit)") else {
            return []
        }
        var req = URLRequest(url: url)
        req.timeoutInterval = 3.5
        guard let (data, resp) = try? await URLSession.shared.data(for: req),
              let http = resp as? HTTPURLResponse,
              (200..<300).contains(http.statusCode),
              let spaces = try? JSONDecoder().decode([HFSpaceDTO].self, from: data) else {
            return []
        }

        return spaces.map { sp in
            let shortName = sp.id.split(separator: "/").last.map(String.init) ?? sp.id
            let prettyTitle = shortName.replacingOccurrences(of: "-", with: " ").replacingOccurrences(of: "_", with: " ")
            return PlayableWebEntry(
                id: "hf-space-\(sp.id.lowercased().replacingOccurrences(of: "/", with: "-"))",
                title: prettyTitle,
                subtitle: "Hugging Face Space (\(sp.id)) · \(sp.likes ?? 0) likes · Interactive WebGPU/AI",
                platform: .hfSpaces,
                genre: "AI / 3D Space",
                urlString: "https://huggingface.co/spaces/\(sp.id)",
                hasDailySeed: false,
                activePlayers: max(8, (sp.likes ?? 20) / 4),
                isUserPinned: false,
                tags: ["webgpu", "creative", "spatial"],
                sessionMinutes: 8,
                juiceScore: 88,
                isMultiplayer: false,
                isCreative: true,
                thumbnailURL: nil
            )
        }
    }

    private func extractXMLTag(_ tag: String, from block: String) -> String? {
        let pattern = "<\(tag)>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/\(tag)>"
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]),
              let match = regex.firstMatch(in: block, range: NSRange(block.startIndex..<block.endIndex, in: block)),
              match.numberOfRanges > 1,
              let range = Range(match.range(at: 1), in: block) else {
            return nil
        }
        let val = String(block[range]).trimmingCharacters(in: .whitespacesAndNewlines)
        return val.isEmpty ? nil : val
    }

    private static let imgSrcRegex: NSRegularExpression? = try? NSRegularExpression(
        pattern: "src=[\"'](https?://[^\"']+\\.(?:png|jpg|jpeg|webp|gif)[^\"']*)[\"']",
        options: [.caseInsensitive]
    )

    private func extractImgSrc(from block: String) -> String? {
        guard let regex = Self.imgSrcRegex,
              let match = regex.firstMatch(in: block, range: NSRange(block.startIndex..<block.endIndex, in: block)),
              match.numberOfRanges > 1,
              let range = Range(match.range(at: 1), in: block) else {
            return nil
        }
        return String(block[range])
    }

    func saveUserPinned(_ entry: PlayableWebEntry) -> [PlayableWebEntry] {
        var existing = loadUserPinned()
        existing.removeAll { $0.id == entry.id || $0.urlString == entry.urlString }
        existing.insert(entry, at: 0)

        let fm = FileManager.default
        let dir = userWorldsFileURL.deletingLastPathComponent()
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)

        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        if let data = try? encoder.encode(existing) {
            try? data.write(to: userWorldsFileURL, options: [.atomic])
        }
        return existing
    }

    func removeUserPinned(id: String) -> [PlayableWebEntry] {
        var existing = loadUserPinned()
        existing.removeAll { $0.id == id }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        if let data = try? encoder.encode(existing) {
            try? data.write(to: userWorldsFileURL, options: [.atomic])
        }
        return existing
    }

    func loadUserPinned() -> [PlayableWebEntry] {
        guard let data = try? Data(contentsOf: userWorldsFileURL),
              let entries = try? JSONDecoder().decode([PlayableWebEntry].self, from: data) else {
            return []
        }
        return entries
    }

    static func inferPlatform(from urlString: String) -> WebGamePlatform {
        let lower = urlString.lowercased()
        if lower.contains("clay.now") || lower.contains("clay.wrong.systems") { return .clay }
        if lower.contains("spawn.co") { return .spawn }
        if lower.contains("opengame.io") { return .opengame }
        if lower.contains("astrocade.com") { return .astrocade }
        if lower.contains("remix.gg") { return .remix }
        if lower.contains("meshy.land") { return .meshy }
        if lower.contains("itch.io") { return .itch }
        if lower.contains("rosebud.ai") { return .rosebud }
        if lower.contains("spline.design") { return .spline }
        if lower.contains("spatial.io") { return .spatial }
        if lower.contains("huggingface.co/spaces") || lower.contains(".hf.space") { return .hfSpaces }
        if lower.contains("xbox.com/play") || lower.contains("geforcenow.com") || lower.contains("boosteroid") { return .cloud }
        return .local
    }

    private static func curatedEntries(localDemoURL: URL) -> [PlayableWebEntry] {
        [
            PlayableWebEntry(
                id: "disc-shift-demo",
                title: "SDK Sandbox · Local Test",
                subtitle: "Local loopback test scene for capslock-live.js slider and ghost hooks",
                platform: .local,
                genre: "Dev · SDK Sandbox",
                urlString: localDemoURL.absoluteString,
                hasDailySeed: false,
                activePlayers: 1,
                isUserPinned: false,
                tags: ["creative"],
                sessionMinutes: 3,
                juiceScore: 72,
                isMultiplayer: false,
                isCreative: true,
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-clay-toybox",
                title: "Clay · WebGPU Physics Toybox",
                subtitle: "Multiplayer Three.js/WebGPU sandbox with live UI sliders & window.clay SDK",
                platform: .clay,
                genre: "WebGPU · Sandbox",
                urlString: "https://clay.now",
                hasDailySeed: true,
                activePlayers: 128,
                isUserPinned: false,
                tags: ["webgpu", "creative", "physics", "multiplayer"],
                sessionMinutes: 15,
                juiceScore: 91,
                isMultiplayer: true,
                isCreative: true,
                artworkName: "clay_shader",
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-spawn-loft",
                title: "Spawn · Tokyo Rain Loft",
                subtitle: "Co-op vibe-coded world with Savi live modding, spatial audio & WGSL rain shaders",
                platform: .spawn,
                genre: "Co-op · World Builder",
                urlString: "https://spawn.co",
                hasDailySeed: true,
                activePlayers: 214,
                isUserPinned: false,
                tags: ["creative", "multiplayer", "spatial", "chill"],
                sessionMinutes: 20,
                juiceScore: 93,
                isMultiplayer: true,
                isCreative: true,
                artworkName: "spawn_tokyo_loft",
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-spawn-grapple",
                title: "Spawn · Low-G Grapple Arena",
                subtitle: "Fast 4-player rooftop grapple scrimmage modded live with Savi + instant room links",
                platform: .spawn,
                genre: "Co-op · Arena",
                urlString: "https://spawn.co",
                hasDailySeed: true,
                activePlayers: 88,
                isUserPinned: false,
                tags: ["multiplayer", "high-skill", "physics", "daily-seed"],
                sessionMinutes: 8,
                juiceScore: 89,
                isMultiplayer: true,
                isCreative: false,
                thumbnailURL: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1808500/header.jpg"
            ),
            PlayableWebEntry(
                id: "disc-opengame-arcade",
                title: "OpenGame · Hyper Drift Playables",
                subtitle: "Punchy 3-minute web arcade runs built with @opengamehq/sdk & Game UI DB MCP",
                platform: .opengame,
                genre: "Arcade · Playables",
                urlString: "https://opengame.io",
                hasDailySeed: true,
                activePlayers: 96,
                isUserPinned: false,
                tags: ["arcade", "daily-seed", "high-skill"],
                sessionMinutes: 4,
                juiceScore: 87,
                isMultiplayer: false,
                isCreative: false,
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-astrocade-feed",
                title: "Astrocade · Orbital Swipe Arcade",
                subtitle: "Instant zero-load microgames curated via Astrocade MCP — ideal for 5-minute breaks",
                platform: .astrocade,
                genre: "Arcade · Microgames",
                urlString: "https://astrocade.com",
                hasDailySeed: false,
                activePlayers: 342,
                isUserPinned: false,
                tags: ["arcade", "chill", "quick"],
                sessionMinutes: 5,
                juiceScore: 84,
                isMultiplayer: false,
                isCreative: false,
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-remix-arena",
                title: "Remix · Daily Bracket Rush",
                subtitle: "Competitive score-attack brackets & instant remixes powered by @remix-gg/sdk",
                platform: .remix,
                genre: "Competitive · Arcade",
                urlString: "https://remix.gg",
                hasDailySeed: true,
                activePlayers: 165,
                isUserPinned: false,
                tags: ["arcade", "high-skill", "daily-seed", "multiplayer"],
                sessionMinutes: 5,
                juiceScore: 88,
                isMultiplayer: true,
                isCreative: true,
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-clay-shader-lab",
                title: "Clay · Shader Sculpture Lounge",
                subtitle: "Relaxed co-op WebGPU shader playground with real-time parameter dials",
                platform: .clay,
                genre: "WebGPU · Chill Creative",
                urlString: "https://clay.now",
                hasDailySeed: false,
                activePlayers: 54,
                isUserPinned: false,
                tags: ["webgpu", "creative", "chill", "spatial"],
                sessionMinutes: 18,
                juiceScore: 90,
                isMultiplayer: true,
                isCreative: true,
                artworkName: "clay_shader",
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-swingverse",
                title: "Swingverse",
                subtitle: "Open-world 3D web-swinging across Manhattan with live multiplayer, checkpoint races, and gamepad support",
                platform: .opengame,
                genre: "3D Web · Web-Swinging",
                urlString: "https://swingverse.app/",
                hasDailySeed: true,
                activePlayers: 255,
                isUserPinned: false,
                tags: ["webgpu", "high-skill", "speedrun", "arcade", "multiplayer", "daily-seed"],
                sessionMinutes: 5,
                juiceScore: 98,
                isMultiplayer: true,
                isCreative: false,
                artworkName: "swingverse",
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-hexgl",
                title: "HexGL · Anti-Gravity WebGL Racer",
                subtitle: "Wipeout-inspired 60fps futuristic WebGL speedrun racer with instant Chrome App + gamepad support",
                platform: .opengame,
                genre: "3D Web · Anti-Grav Racing",
                urlString: "https://hexgl.bkcore.com/play/",
                hasDailySeed: true,
                activePlayers: 142,
                isUserPinned: false,
                tags: ["webgpu", "high-skill", "speedrun", "arcade"],
                sessionMinutes: 8,
                juiceScore: 93,
                isMultiplayer: false,
                isCreative: false,
                artworkName: "hexgl",
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-meshy-land",
                title: "Meshy Land · AI 3D Playable Worlds",
                subtitle: "Community 3D browser games & interactive worlds powered by Meshy AI & ThreeRT",
                platform: .meshy,
                genre: "3D Web · ThreeRT",
                urlString: "https://meshy.land/",
                hasDailySeed: false,
                activePlayers: 194,
                isUserPinned: false,
                tags: ["webgpu", "creative", "spatial", "multiplayer", "arcade"],
                sessionMinutes: 12,
                juiceScore: 92,
                isMultiplayer: true,
                isCreative: true,
                artworkName: "meshy_land",
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-xbox-cloud",
                title: "Xbox Cloud Gaming",
                subtitle: "Stream AAA Game Pass titles on Apple Silicon in frameless Chrome App Mode + DualSense/Xbox",
                platform: .cloud,
                genre: "Cloud · Gamepad",
                urlString: "https://www.xbox.com/play",
                hasDailySeed: false,
                activePlayers: 920,
                isUserPinned: false,
                tags: ["multiplayer", "high-skill", "arcade"],
                sessionMinutes: 30,
                juiceScore: 95,
                isMultiplayer: true,
                isCreative: false,
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-geforce-now",
                title: "NVIDIA GeForce NOW",
                subtitle: "Play your Steam/Epic PC library at 120fps RTX on macOS via Chrome App Mode",
                platform: .cloud,
                genre: "Cloud · RTX Stream",
                urlString: "https://play.geforcenow.com",
                hasDailySeed: false,
                activePlayers: 780,
                isUserPinned: false,
                tags: ["multiplayer", "high-skill"],
                sessionMinutes: 35,
                juiceScore: 95,
                isMultiplayer: true,
                isCreative: false,
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-rosebud-ai",
                title: "Rosebud AI · Playable Worlds",
                subtitle: "AI-generated 3D & 2D interactive web games built with Phaser & Three.js",
                platform: .rosebud,
                genre: "AI Games · Web",
                urlString: "https://play.rosebud.ai",
                hasDailySeed: false,
                activePlayers: 145,
                isUserPinned: false,
                tags: ["creative", "arcade", "quick"],
                sessionMinutes: 6,
                juiceScore: 87,
                isMultiplayer: false,
                isCreative: true,
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-spline-community",
                title: "Spline · Interactive 3D Scenes",
                subtitle: "Real-time WebGL interactive toys, physics rooms & playable 3D design worlds",
                platform: .spline,
                genre: "WebGL · 3D Design",
                urlString: "https://app.spline.design/community",
                hasDailySeed: false,
                activePlayers: 112,
                isUserPinned: false,
                tags: ["webgpu", "creative", "chill", "spatial"],
                sessionMinutes: 10,
                juiceScore: 91,
                isMultiplayer: false,
                isCreative: true,
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-spatial-worlds",
                title: "Spatial.io · Multiplayer 3D Hubs",
                subtitle: "Cross-platform browser + Quest 3 multiplayer 3D worlds built with Unity WebGL",
                platform: .spatial,
                genre: "Spatial · Multiplayer",
                urlString: "https://www.spatial.io",
                hasDailySeed: false,
                activePlayers: 230,
                isUserPinned: false,
                tags: ["spatial", "multiplayer", "chill"],
                sessionMinutes: 15,
                juiceScore: 88,
                isMultiplayer: true,
                isCreative: true,
                thumbnailURL: nil
            ),
            PlayableWebEntry(
                id: "disc-itch-web",
                title: "itch.io · Featured HTML5 Indie",
                subtitle: "Instant zero-install indie web games — refreshes live from itch.io web feeds",
                platform: .itch,
                genre: "Indie · HTML5",
                urlString: "https://itch.io/games/platform-web",
                hasDailySeed: false,
                activePlayers: 410,
                isUserPinned: false,
                tags: ["arcade", "quick", "indie"],
                sessionMinutes: 8,
                juiceScore: 89,
                isMultiplayer: false,
                isCreative: false,
                thumbnailURL: nil
            )
        ]
    }
}
