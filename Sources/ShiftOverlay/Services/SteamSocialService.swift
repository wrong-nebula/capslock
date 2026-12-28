import Foundation

/// Live Steam social connector:
/// 1. Parses local `~/Library/Application Support/Steam/config/loginusers.vdf` to auto-detect
///    your own SteamID64 and PersonaName with zero login.
/// 2. With a free personal Steam Web API Key (stored in Keychain), polls real Steam Friends,
///    real avatars, live online state, and real-time `"In-Game: ..."` titles.
struct SteamSocialService: Sendable {
    struct LocalSteamUser: Sendable {
        let steamID64: String
        let accountName: String
        let personaName: String
    }

    private struct FriendListEnvelope: Decodable {
        struct FriendsList: Decodable {
            struct Entry: Decodable {
                let steamid: String
            }
            let friends: [Entry]
        }
        let friendslist: FriendsList?
    }

    private struct SummariesEnvelope: Decodable {
        struct Response: Decodable {
            struct Player: Decodable {
                let steamid: String
                let personaname: String
                let avatarmedium: String?
                let profileurl: String?
                let personastate: Int?
                let gameextrainfo: String?
                let gameid: String?
            }
            let players: [Player]
        }
        let response: Response?
    }

    func detectLocalSteamAccount() -> LocalSteamUser? {
        let vdfURL = FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Application Support/Steam/config/loginusers.vdf")
        guard let text = try? String(contentsOf: vdfURL, encoding: .utf8) else {
            return nil
        }

        // Match each 17-digit SteamID64 block inside loginusers.vdf
        let blockPattern = "\"(7656119[0-9]{10})\"\\s*\\{([^\\}]+)\\}"
        guard let regex = try? NSRegularExpression(pattern: blockPattern, options: []) else {
            return nil
        }

        let nsRange = NSRange(text.startIndex..<text.endIndex, in: text)
        let matches = regex.matches(in: text, range: nsRange)

        var fallback: LocalSteamUser?
        for match in matches {
            guard match.numberOfRanges >= 3,
                  let idRange = Range(match.range(at: 1), in: text),
                  let bodyRange = Range(match.range(at: 2), in: text) else {
                continue
            }

            let steamID = String(text[idRange])
            let body = String(text[bodyRange])
            let account = extractVDFValue(key: "AccountName", from: body) ?? steamID
            let persona = extractVDFValue(key: "PersonaName", from: body) ?? account
            let isMostRecent = extractVDFValue(key: "MostRecent", from: body) == "1"

            let user = LocalSteamUser(steamID64: steamID, accountName: account, personaName: persona)
            if isMostRecent {
                return user
            }
            if fallback == nil {
                fallback = user
            }
        }
        return fallback
    }

    func fetchFriends(steamID64: String, apiKey: String, limit: Int = 24) async -> [DiscoveredFriendCandidate] {
        guard let listURL = URL(string: "https://api.steampowered.com/ISteamUser/GetFriendList/v1/?key=\(apiKey)&steamid=\(steamID64)&relationship=friend") else {
            return []
        }

        guard let (listData, listResp) = try? await URLSession.shared.data(from: listURL),
              let httpList = listResp as? HTTPURLResponse,
              (200..<300).contains(httpList.statusCode),
              let envelope = try? JSONDecoder().decode(FriendListEnvelope.self, from: listData),
              let rawFriends = envelope.friendslist?.friends,
              !rawFriends.isEmpty else {
            return []
        }

        let batchIDs = rawFriends.prefix(60).map(\.steamid).joined(separator: ",")
        guard let sumURL = URL(string: "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=\(apiKey)&steamids=\(batchIDs)"),
              let (sumData, sumResp) = try? await URLSession.shared.data(from: sumURL),
              let httpSum = sumResp as? HTTPURLResponse,
              (200..<300).contains(httpSum.statusCode),
              let summaries = try? JSONDecoder().decode(SummariesEnvelope.self, from: sumData),
              let players = summaries.response?.players else {
            return []
        }

        return Self.candidates(from: players.map {
            SteamAccountService.Friend(
                steamId: $0.steamid,
                name: $0.personaname,
                avatarUrl: $0.avatarmedium,
                online: ($0.personastate ?? 0) > 0,
                gameName: $0.gameextrainfo,
                gameId: $0.gameid
            )
        }, limit: limit)
    }

    /// Friends in a game come first, then online, then everyone else.
    static func candidates(from friends: [SteamAccountService.Friend], limit: Int) -> [DiscoveredFriendCandidate] {
        func rank(_ friend: SteamAccountService.Friend) -> Int {
            friend.gameName?.isEmpty == false ? 2 : (friend.online ? 1 : 0)
        }
        let sorted = friends.sorted { lhs, rhs in
            rank(lhs) != rank(rhs)
                ? rank(lhs) > rank(rhs)
                : lhs.name.localizedCaseInsensitiveCompare(rhs.name) == .orderedAscending
        }
        return sorted.prefix(limit).map { friend in
            let game = friend.gameName.flatMap { $0.isEmpty ? nil : $0 }
            let joinURI = friend.gameId.flatMap { $0.isEmpty ? nil : "steam://rungameid/\($0)" }
                ?? "steam://friends/message/\(friend.steamId)"
            return DiscoveredFriendCandidate(
                id: "steam-\(friend.steamId)",
                name: friend.name,
                initials: GitHubSocialService.initials(from: friend.name),
                avatarURL: friend.avatarUrl,
                githubHandle: nil,
                xHandle: nil,
                steamID: friend.steamId,
                activity: game.map { "In-Game · \($0)" } ?? (friend.online ? "Online on Steam" : "Steam Friend · Offline"),
                playableURL: nil,
                playableTitle: game,
                joinURI: joinURI,
                sourceLabel: game != nil ? "Steam In-Game" : "Steam Friend",
                surface: .steam,
                isOnline: friend.online || game != nil,
                currentGameName: game
            )
        }
    }

    private func extractVDFValue(key: String, from block: String) -> String? {
        let pattern = "\"\(key)\"\\s+\"([^\"]+)\""
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else {
            return nil
        }
        let range = NSRange(block.startIndex..<block.endIndex, in: block)
        guard let match = regex.firstMatch(in: block, range: range),
              match.numberOfRanges > 1,
              let valueRange = Range(match.range(at: 1), in: block) else {
            return nil
        }
        return String(block[valueRange])
    }
}
