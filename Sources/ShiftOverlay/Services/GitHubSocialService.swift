import Foundation

/// Live GitHub social connector:
/// 1. Auto-detects an existing `gh` CLI login (`gh auth token`) for zero-friction 1-click connect.
/// 2. Falls back to a Personal Access Token stored in macOS Keychain.
/// 3. Discovers GitHub mutuals (`following ∩ followers`), enriches real avatars, auto-cross-links
///    each mutual's `twitter_username` (free X discovery!), and detects playable web/game links.
struct GitHubSocialService: Sendable {
    struct AuthenticatedProfile: Sendable {
        let login: String
        let name: String
        let avatarURL: String?
        let twitterUsername: String?
    }

    private struct GHUserBasic: Decodable {
        let login: String
        let avatar_url: String?
    }

    private struct GHUserDetail: Decodable {
        let login: String
        let name: String?
        let avatar_url: String?
        let bio: String?
        let blog: String?
        let twitter_username: String?
        let html_url: String?
        let public_repos: Int?
    }

    func detectGHCLIToken() -> String? {
        let candidates = [
            "/opt/homebrew/bin/gh",
            "/usr/local/bin/gh",
            "/usr/bin/gh"
        ]
        guard let ghPath = candidates.first(where: { FileManager.default.isExecutableFile(atPath: $0) }) else {
            return nil
        }

        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: ghPath)
        proc.arguments = ["auth", "token"]
        let pipe = Pipe()
        proc.standardOutput = pipe
        proc.standardError = Pipe()

        do {
            try proc.run()
            proc.waitUntilExit()
            guard proc.terminationStatus == 0 else { return nil }
            let data = pipe.fileHandleForReading.readDataToEndOfFile()
            let token = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines)
            return (token?.isEmpty == false) ? token : nil
        } catch {
            return nil
        }
    }

    func fetchAuthenticatedProfile(token: String) async -> AuthenticatedProfile? {
        guard let detail: GHUserDetail = await fetchJSON(
            urlString: "https://api.github.com/user",
            token: token
        ) else {
            return nil
        }

        let cleanName = (detail.name?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap {
            $0.isEmpty ? nil : $0
        } ?? detail.login

        return AuthenticatedProfile(
            login: detail.login,
            name: cleanName,
            avatarURL: detail.avatar_url,
            twitterUsername: sanitizeHandle(detail.twitter_username)
        )
    }

    func discoverMutuals(token: String, limit: Int = 12) async -> [DiscoveredFriendCandidate] {
        async let followingTask: [GHUserBasic]? = fetchJSON(
            urlString: "https://api.github.com/user/following?per_page=60",
            token: token
        )
        async let followersTask: [GHUserBasic]? = fetchJSON(
            urlString: "https://api.github.com/user/followers?per_page=60",
            token: token
        )

        let following = await followingTask ?? []
        let followers = await followersTask ?? []
        guard !following.isEmpty else { return [] }

        let followerSet = Set(followers.map { $0.login.lowercased() })
        let mutuals = following.filter { followerSet.contains($0.login.lowercased()) }
        let ordered = mutuals + following.filter { !followerSet.contains($0.login.lowercased()) }
        let slice = Array(ordered.prefix(limit))

        return await withTaskGroup(of: (Int, DiscoveredFriendCandidate?).self) { group in
            for (index, user) in slice.enumerated() {
                let isMutual = followerSet.contains(user.login.lowercased())
                group.addTask {
                    let detail: GHUserDetail? = await fetchJSON(
                        urlString: "https://api.github.com/users/\(user.login)",
                        token: token
                    )
                    let displayName = (detail?.name?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap {
                        $0.isEmpty ? nil : $0
                    } ?? user.login

                    let xHandle = sanitizeHandle(detail?.twitter_username)
                    let playable = extractPlayableLink(blog: detail?.blog, bio: detail?.bio, login: user.login)
                    let bioSummary = detail?.bio?.trimmingCharacters(in: .whitespacesAndNewlines)

                    let activity: String
                    if let playable {
                        activity = "Playable world · \(playable.title)"
                    } else if let bioSummary, !bioSummary.isEmpty {
                        activity = String(bioSummary.prefix(72))
                    } else if let repos = detail?.public_repos, repos > 0 {
                        activity = "GitHub \(isMutual ? "mutual" : "following") · \(repos) public repos"
                    } else {
                        activity = "GitHub \(isMutual ? "mutual" : "following") · @\(user.login)"
                    }

                    let candidate = DiscoveredFriendCandidate(
                        id: "gh-\(user.login.lowercased())",
                        name: displayName,
                        initials: Self.initials(from: displayName),
                        avatarURL: detail?.avatar_url ?? user.avatar_url,
                        githubHandle: user.login,
                        xHandle: xHandle,
                        steamID: nil,
                        activity: activity,
                        playableURL: playable?.url,
                        playableTitle: playable?.title,
                        joinURI: playable?.url ?? detail?.html_url ?? "https://github.com/\(user.login)",
                        sourceLabel: isMutual ? "GitHub Mutual" : "GitHub Following",
                        surface: playable != nil ? .spawn : .desktop,
                        isOnline: true,
                        currentGameName: playable?.title
                    )
                    return (index, candidate)
                }
            }

            var indexed: [(Int, DiscoveredFriendCandidate)] = []
            for await (idx, cand) in group {
                if let cand {
                    indexed.append((idx, cand))
                }
            }
            return indexed.sorted { $0.0 < $1.0 }.map(\.1)
        }
    }

    private func fetchJSON<T: Decodable>(urlString: String, token: String) async -> T? {
        guard let url = URL(string: urlString) else { return nil }
        var req = URLRequest(url: url)
        req.timeoutInterval = 8
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("CAPSLOCK-Overlay-macOS", forHTTPHeaderField: "User-Agent")

        guard let (data, response) = try? await URLSession.shared.data(for: req),
              let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            return nil
        }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    private func sanitizeHandle(_ raw: String?) -> String? {
        guard let raw else { return nil }
        let cleaned = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            .trimmingCharacters(in: CharacterSet(charactersIn: "@"))
        return cleaned.isEmpty ? nil : cleaned
    }

    private func extractPlayableLink(blog: String?, bio: String?, login: String) -> (url: String, title: String)? {
        let playableHosts = [
            "itch.io", "spawn.co", "clay.is", "clay.gg", "opengame.org",
            "astrocade.com", "remix.gg", "meshy.land", "github.io", "vercel.app", "netlify.app"
        ]

        var candidates: [String] = []
        if let blog = blog?.trimmingCharacters(in: .whitespacesAndNewlines), !blog.isEmpty {
            candidates.append(blog.hasPrefix("http") ? blog : "https://\(blog)")
        }
        if let bio, let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) {
            let matches = detector.matches(in: bio, range: NSRange(bio.startIndex..., in: bio))
            for match in matches {
                if let urlStr = match.url?.absoluteString {
                    candidates.append(urlStr)
                }
            }
        }

        for rawURL in candidates {
            guard let parsed = URL(string: rawURL), let host = parsed.host?.lowercased() else { continue }
            if playableHosts.contains(where: { host.contains($0) }) {
                let hostClean = host.replacingOccurrences(of: "www.", with: "")
                return (rawURL, "@\(login) on \(hostClean)")
            }
        }
        return nil
    }

    static func initials(from name: String) -> String {
        let parts = name.split(whereSeparator: { $0 == " " || $0 == "_" || $0 == "-" })
        if parts.count >= 2 {
            return String(parts[0].prefix(1) + parts[1].prefix(1)).uppercased()
        }
        return String(name.prefix(2)).uppercased()
    }
}
