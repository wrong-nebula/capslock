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

        // Prioritize In-Game first, then Online, then Offline
        let sorted = players.sorted { lhs, rhs in
            let lRank = (lhs.gameextrainfo != nil ? 2 : ((lhs.personastate ?? 0) > 0 ? 1 : 0))
            let rRank = (rhs.gameextrainfo != nil ? 2 : ((rhs.personastate ?? 0) > 0 ? 1 : 0))
            if lRank != rRank { return lRank > rRank }
            return lhs.personaname.localizedCaseInsensitiveCompare(rhs.personaname) == .orderedAscending
        }

        return sorted.prefix(limit).map { player in
            let online = (player.personastate ?? 0) > 0 || player.gameextrainfo != nil
            let activity: String
            if let game = player.gameextrainfo, !game.isEmpty {
                activity = "In-Game · \(game)"
            } else if online {
                activity = "Online on Steam"
            } else {
                activity = "Steam Friend · Offline"
            }

            let joinURI: String
            if let gid = player.gameid, !gid.isEmpty {
                joinURI = "steam://rungameid/\(gid)"
            } else {
                joinURI = "steam://friends/message/\(player.steamid)"
            }

            return DiscoveredFriendCandidate(
                id: "steam-\(player.steamid)",
                name: player.personaname,
                initials: GitHubSocialService.initials(from: player.personaname),
                avatarURL: player.avatarmedium,
                githubHandle: nil,
                xHandle: nil,
                steamID: player.steamid,
                activity: activity,
                playableURL: nil,
                playableTitle: player.gameextrainfo,
                joinURI: joinURI,
                sourceLabel: player.gameextrainfo != nil ? "Steam In-Game" : "Steam Friend",
                surface: .steam,
                isOnline: online,
                currentGameName: player.gameextrainfo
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
