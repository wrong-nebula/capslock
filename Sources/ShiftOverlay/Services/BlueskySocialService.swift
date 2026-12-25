import Foundation

/// 100% Free Public ATProto Bluesky connector (`public.api.bsky.app`) — zero API key or paywall!
/// Pulls real Bluesky profile, real mutuals (`follows ∩ followers`), avatars, bios,
/// playable links, and 1-click Share Run on Bluesky composer links.
struct BlueskySocialService: Sendable {
    struct ProfileResult: Sendable {
        let did: String
        let handle: String
        let displayName: String
        let avatarURL: String?
    }

    private struct ActorDTO: Decodable {
        let did: String
        let handle: String
        let displayName: String?
        let avatar: String?
        let description: String?
    }

    private struct FollowsEnvelope: Decodable {
        let follows: [ActorDTO]?
    }

    private struct FollowersEnvelope: Decodable {
        let followers: [ActorDTO]?
    }

    func normalizeHandle(_ raw: String) -> String {
        let cleaned = raw
            .replacingOccurrences(of: "https://bsky.app/profile/", with: "")
            .trimmingCharacters(in: CharacterSet(charactersIn: " @/\n\r\t"))
            .lowercased()
        guard !cleaned.isEmpty, cleaned.count <= 128 else { return "" }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyz0123456789.-")
        guard cleaned.unicodeScalars.allSatisfy({ allowed.contains($0) }) else { return "" }
        if cleaned.contains(".") { return cleaned }
        return "\(cleaned).bsky.social"
    }

    func fetchProfile(handle rawHandle: String) async -> ProfileResult? {
        let handle = normalizeHandle(rawHandle)
        guard !handle.isEmpty,
              let encoded = handle.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let url = URL(string: "https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=\(encoded)") else {
            return nil
        }

        guard let actor: ActorDTO = await fetchJSON(url: url) else { return nil }
        let name = (actor.displayName?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap {
            $0.isEmpty ? nil : $0
        } ?? actor.handle

        return ProfileResult(did: actor.did, handle: actor.handle, displayName: name, avatarURL: actor.avatar)
    }

    func discoverMutuals(handle rawHandle: String, limit: Int = 16) async -> [DiscoveredFriendCandidate] {
        let handle = normalizeHandle(rawHandle)
        guard !handle.isEmpty,
              let encoded = handle.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let followsURL = URL(string: "https://public.api.bsky.app/xrpc/app.bsky.graph.getFollows?actor=\(encoded)&limit=60"),
              let followersURL = URL(string: "https://public.api.bsky.app/xrpc/app.bsky.graph.getFollowers?actor=\(encoded)&limit=60") else {
            return []
        }

        async let followsResp: FollowsEnvelope? = fetchJSON(url: followsURL)
        async let followersResp: FollowersEnvelope? = fetchJSON(url: followersURL)

        let follows = await followsResp?.follows ?? []
        let followers = await followersResp?.followers ?? []
        guard !follows.isEmpty else { return [] }

        let followerDIDs = Set(followers.map(\.did))
        let mutuals = follows.filter { followerDIDs.contains($0.did) }
        let ordered = mutuals + follows.filter { !followerDIDs.contains($0.did) }

        return ordered.prefix(limit).map { actor in
            let isMutual = followerDIDs.contains(actor.did)
            let name = (actor.displayName?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap {
                $0.isEmpty ? nil : $0
            } ?? actor.handle
            let playable = extractPlayableLink(from: actor.description, handle: actor.handle)
            let bio = actor.description?.trimmingCharacters(in: .whitespacesAndNewlines)

            let activity: String
            if let playable {
                activity = "Playable world · \(playable.title)"
            } else if let bio, !bio.isEmpty {
                activity = String(bio.prefix(70))
            } else {
                activity = "Bluesky \(isMutual ? "mutual" : "following") · @\(actor.handle)"
            }

            return DiscoveredFriendCandidate(
                id: "bsky-\(actor.handle.lowercased())",
                name: name,
                initials: GitHubSocialService.initials(from: name),
                avatarURL: actor.avatar,
                githubHandle: nil,
                xHandle: nil,
                blueskyHandle: actor.handle,
                steamID: nil,
                twitchHandle: nil,
                activity: activity,
                playableURL: playable?.url,
                playableTitle: playable?.title,
                joinURI: playable?.url ?? "https://bsky.app/profile/\(actor.handle)",
                sourceLabel: isMutual ? "Bluesky Mutual" : "Bluesky Following",
                surface: playable != nil ? .spawn : .desktop,
                isOnline: true,
                currentGameName: playable?.title
            )
        }
    }

    func makeShareIntentURL(text: String) -> URL? {
        var comps = URLComponents(string: "https://bsky.app/intent/compose")
        comps?.queryItems = [URLQueryItem(name: "text", value: text)]
        return comps?.url
    }

    private func fetchJSON<T: Decodable>(url: URL) async -> T? {
        var req = URLRequest(url: url)
        req.timeoutInterval = 6
        req.setValue("CAPSLOCK-Overlay-macOS", forHTTPHeaderField: "User-Agent")
        guard let (data, resp) = try? await URLSession.shared.data(for: req),
              let http = resp as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            return nil
        }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    private func extractPlayableLink(from bio: String?, handle: String) -> (url: String, title: String)? {
        guard let bio, !bio.isEmpty,
              let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) else {
            return nil
        }
        let playableHosts = [
            "meshy.land", "itch.io", "spawn.co", "clay.now", "opengame.io",
            "astrocade.com", "remix.gg", "rosebud.ai", "spline.design", "spatial.io", "github.io"
        ]
        for match in detector.matches(in: bio, range: NSRange(bio.startIndex..., in: bio)) {
            guard let url = match.url, let host = url.host?.lowercased() else { continue }
            if playableHosts.contains(where: { host.contains($0) }) {
                return (url.absoluteString, "@\(handle.split(separator: ".").first ?? "bsky") on \(host)")
            }
        }
        return nil
    }
}
