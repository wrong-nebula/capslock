import Foundation

/// The CAPSLOCK game library: the same catalog as capslock.run/games, kept on disk so it opens
/// instantly and still works offline.
struct CapslockCatalogService: Sendable {
    static let feedURL = "https://capslock.run/api/v1/feed?limit=1000"
    private static let fallbackFeedURL = "https://clay.wrong.systems/api/v1/capslock/feed?limit=12"

    var cacheFileURL: URL {
        CapslockPaths.file("catalog.json")
    }

    private struct FeedEnvelope: Decodable {
        let games: [FeedGame]?
    }

    private struct FeedGame: Decodable {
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

    func loadCached() -> [PlayableWebEntry] {
        guard let data = try? Data(contentsOf: cacheFileURL) else { return [] }
        return Self.entries(from: data)
    }

    /// Returns `nil` when no source answered, so callers can keep what they already have.
    func fetch() async -> [PlayableWebEntry]? {
        for (index, rawURL) in [Self.feedURL, Self.fallbackFeedURL].enumerated() {
            guard let url = URL(string: rawURL) else { continue }
            var req = URLRequest(url: url)
            req.timeoutInterval = 8
            req.setValue(UsageStatsService.userAgent, forHTTPHeaderField: "User-Agent")
            guard let (data, resp) = try? await URLSession.shared.data(for: req),
                  let http = resp as? HTTPURLResponse,
                  (200..<300).contains(http.statusCode) else { continue }
            let entries = Self.entries(from: data)
            guard !entries.isEmpty else { continue }
            if index == 0 {
                try? FileManager.default.createDirectory(
                    at: cacheFileURL.deletingLastPathComponent(),
                    withIntermediateDirectories: true
                )
                try? data.write(to: cacheFileURL, options: .atomic)
            }
            return entries
        }
        return nil
    }

    static func entries(from data: Data) -> [PlayableWebEntry] {
        guard let games = (try? JSONDecoder().decode(FeedEnvelope.self, from: data))?.games else { return [] }
        var seen: Set<String> = []
        return games.compactMap { game in
            // Only real web pages: the launcher hands this straight to the browser.
            guard let url = URL(string: game.playUrl), url.scheme == "https", url.host != nil,
                  !game.slug.isEmpty, seen.insert(game.slug).inserted else { return nil }
            let isClay = game.sourceKind == "clay" || game.platform == "clay"
            let platform = isClay ? .clay : PlayableWebDiscoveryService.inferPlatform(from: game.playUrl)
            let author = game.authorHandle.map { "@\($0)" } ?? "community"
            let tagline = game.tagline?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let tags = game.tags ?? []
            return PlayableWebEntry(
                id: game.id ?? "registry-\(game.slug)",
                title: game.title,
                subtitle: tagline.isEmpty ? "Published by \(author)" : "\(tagline) · \(author)",
                platform: platform,
                genre: tags.first { !isGenericTag($0) }.map(displayName(forTag:)) ?? game.genre ?? "Web",
                urlString: game.playUrl,
                hasDailySeed: game.hasDailySeed ?? false,
                activePlayers: 0,
                isUserPinned: false,
                tags: tags,
                sessionMinutes: 6,
                juiceScore: (game.hasLiveControls ?? false) ? 94 : 88,
                isMultiplayer: tags.contains("multiplayer"),
                isCreative: isClay || tags.contains("sandbox"),
                thumbnailURL: game.thumbnailUrl,
                catalogSlug: game.slug
            )
        }
    }

    /// Tags that say where a game comes from or how it is built, not what kind of game it is.
    private static func isGenericTag(_ tag: String) -> Bool {
        ["web", "top", "spawn", "clay", "itch", "itch.io", "webgl", "webgpu", "daily", "daily-seed", "browser"]
            .contains(tag.lowercased())
    }

    static func displayName(forTag tag: String) -> String {
        let words = tag.replacingOccurrences(of: "-", with: " ")
        return words.count <= 2 || ["rpg", "fps", "rts"].contains(words) ? words.uppercased() : words.prefix(1).uppercased() + words.dropFirst()
    }

    /// Ranks title matches first, then tags, then descriptions. Every word has to match somewhere.
    static func search(_ games: [PlayableWebEntry], query: String, tag: String?) -> [PlayableWebEntry] {
        let pool = tag.map { wanted in games.filter { $0.tags.contains(wanted) } } ?? games
        let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !needle.isEmpty else { return pool }
        let words = needle.split(whereSeparator: \.isWhitespace).map(String.init)

        let scored = pool.enumerated().compactMap { index, game -> (score: Int, index: Int, game: PlayableWebEntry)? in
            let title = game.title.lowercased()
            let tags = game.tags.joined(separator: " ").lowercased()
            let detail = "\(game.subtitle) \(game.platform.displayName)".lowercased()
            let score: Int
            if title == needle {
                score = 100
            } else if title.hasPrefix(needle) {
                score = 80
            } else if title.contains(needle) {
                score = 60
            } else if words.allSatisfy({ title.contains($0) || tags.contains($0) }) {
                score = 40
            } else if words.allSatisfy({ title.contains($0) || tags.contains($0) || detail.contains($0) }) {
                score = 20
            } else {
                return nil
            }
            return (score, index, game)
        }
        return scored
            .sorted { $0.score != $1.score ? $0.score > $1.score : $0.index < $1.index }
            .map(\.game)
    }

    /// The most common tags, used as filter chips.
    static func topTags(_ games: [PlayableWebEntry], limit: Int) -> [String] {
        var counts: [String: Int] = [:]
        for game in games {
            for tag in Set(game.tags) where !isGenericTag(tag) { counts[tag, default: 0] += 1 }
        }
        return counts
            .sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }
            .prefix(limit)
            .map(\.key)
    }
}
