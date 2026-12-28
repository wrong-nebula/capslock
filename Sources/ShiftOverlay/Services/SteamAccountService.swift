import CryptoKit
import Foundation

/// A game on the player's Steam account, whether or not it is on this Mac.
struct SteamOwnedGame: Codable, Equatable, Sendable {
    let appId: Int
    let name: String
    let minutes: Int
    /// Seconds since 1970, or 0 when it has never been played.
    let lastPlayed: Int
}

/// The Steam library as last fetched, kept on this Mac so it shows up straight away.
struct SteamLibrarySnapshot: Codable, Sendable {
    let steamID: String
    let fetchedAt: Date
    /// False when the player's Steam settings hide their games.
    let visible: Bool
    let games: [SteamOwnedGame]
}

enum SteamAccountError: Error, Equatable {
    case signedOut
    case notReady
    case unavailable
}

/// Talks to capslock.run for Steam sign-in, the owned games list and friends.
/// The player signs in on Steam's own site; the app only ever holds a pass from our server.
struct SteamAccountService: Sendable {
    struct PendingSignIn: Sendable {
        let verifier: String
        let url: URL
        let startedAt: Date
        var isFresh: Bool { Date().timeIntervalSince(startedAt) < 15 * 60 }
    }

    struct Session: Decodable, Sendable {
        let token: String
        let steamId: String
        let name: String
        let avatarUrl: String?
    }

    struct Friend: Decodable, Sendable {
        let steamId: String
        let name: String
        let avatarUrl: String?
        let online: Bool
        let gameName: String?
        let gameId: String?
    }

    struct Library: Decodable, Sendable {
        let visible: Bool
        let games: [SteamOwnedGame]
    }

    private struct FriendList: Decodable { let friends: [Friend] }

    var site = URL(string: "https://capslock.run")!
    var session = URLSession.shared

    func beginSignIn() -> PendingSignIn {
        var random = SystemRandomNumberGenerator()
        let secret = Data((0..<32).map { _ in UInt8.random(in: .min ... .max, using: &random) })
        let verifier = Self.base64URL(secret)
        let challenge = Self.base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
        var parts = URLComponents(url: site.appendingPathComponent("api/v1/steam/signin"), resolvingAgainstBaseURL: false)!
        parts.queryItems = [URLQueryItem(name: "challenge", value: challenge)]
        return PendingSignIn(verifier: verifier, url: parts.url!, startedAt: Date())
    }

    /// The code from `capslock://steam?code=…`, or nil for any other link.
    static func signInCode(from url: URL) -> String? {
        guard url.host?.lowercased() == "steam",
              let code = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "code" })?.value,
              !code.isEmpty, code.count <= 1024 else { return nil }
        return code
    }

    func finishSignIn(code: String, verifier: String) async throws -> Session {
        var request = URLRequest(url: site.appendingPathComponent("api/v1/steam/exchange"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["code": code, "verifier": verifier])
        return try await load(request)
    }

    func library(token: String) async throws -> Library {
        try await load(authorized("library", token: token))
    }

    func friends(token: String) async throws -> [Friend] {
        let list: FriendList = try await load(authorized("friends", token: token))
        return list.friends
    }

    /// For players who use their own Steam key instead of signing in. Goes straight to Steam.
    func library(steamID: String, apiKey: String) async throws -> Library {
        var parts = URLComponents(string: "https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/")!
        parts.queryItems = [
            URLQueryItem(name: "key", value: apiKey),
            URLQueryItem(name: "steamid", value: steamID),
            URLQueryItem(name: "include_appinfo", value: "1"),
            URLQueryItem(name: "include_played_free_games", value: "1")
        ]
        guard let url = parts.url,
              let (data, response) = try? await session.data(from: url),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let library = Self.library(fromSteamReply: data) else { throw SteamAccountError.unavailable }
        return library
    }

    static func library(fromSteamReply data: Data) -> Library? {
        struct Reply: Decodable {
            struct Body: Decodable {
                struct Game: Decodable {
                    let appid: Int
                    let name: String?
                    let playtime_forever: Int?
                    let rtime_last_played: Int?
                }
                let game_count: Int?
                let games: [Game]?
            }
            let response: Body
        }
        guard let body = (try? JSONDecoder().decode(Reply.self, from: data))?.response else { return nil }
        let games = (body.games ?? []).compactMap { game -> SteamOwnedGame? in
            guard let name = game.name, !name.isEmpty else { return nil }
            return SteamOwnedGame(appId: game.appid, name: name, minutes: game.playtime_forever ?? 0, lastPlayed: game.rtime_last_played ?? 0)
        }
        return Library(visible: body.game_count != nil, games: games)
    }

    /// Owned games that are not on this Mac, most recently played first.
    static func notInstalled(_ games: [SteamOwnedGame], installedIDs: Set<String>) -> [ExperienceItem] {
        games
            .filter { !installedIDs.contains("steam-\($0.appId)") }
            .sorted {
                $0.lastPlayed != $1.lastPlayed
                    ? $0.lastPlayed > $1.lastPlayed
                    : $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending
            }
            .map { game in
                let played = game.minutes == 0 ? "Never played"
                    : game.minutes < 60 ? "\(game.minutes) min on Steam"
                    : "\(game.minutes / 60) h on Steam"
                return ExperienceItem(
                    id: "steam-\(game.appId)",
                    title: game.name,
                    subtitle: "In your Steam library · \(played)",
                    surface: .steam,
                    badge: "Not installed",
                    launchURL: URL(string: "steam://install/\(game.appId)"),
                    filePath: nil,
                    isLocalDiscovery: false,
                    friendCount: 0,
                    remoteImageURL: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/\(game.appId)/header.jpg"
                )
            }
    }

    private func authorized(_ path: String, token: String) -> URLRequest {
        var request = URLRequest(url: site.appendingPathComponent("api/v1/steam/\(path)"))
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.cachePolicy = .reloadIgnoringLocalCacheData
        return request
    }

    private func load<T: Decodable>(_ base: URLRequest) async throws -> T {
        var request = base
        request.timeoutInterval = 25
        request.setValue(UsageStatsService.userAgent, forHTTPHeaderField: "User-Agent")
        guard let (data, response) = try? await session.data(for: request) else { throw SteamAccountError.unavailable }
        switch (response as? HTTPURLResponse)?.statusCode {
        case 200: break
        case 401: throw SteamAccountError.signedOut
        case 503: throw SteamAccountError.notReady
        default: throw SteamAccountError.unavailable
        }
        guard let value = try? JSONDecoder().decode(T.self, from: data) else { throw SteamAccountError.unavailable }
        return value
    }

    private static func base64URL(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
