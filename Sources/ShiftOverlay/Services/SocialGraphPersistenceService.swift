import Foundation

/// Persists connected social profiles & discovered friends at `~/.config/capslock/social_graph.json` (mode 0600),
/// builds/parses `capslock://friend?...` (and legacy `shift://`) universal invite links, builds X share intents,
/// and imports X mutual handle lists / JSON exports.
struct SocialGraphPersistenceService: Sendable {
    var fileURL: URL {
        CapslockPaths.file("social_graph.json")
    }

    func load() -> SocialGraphSnapshot {
        guard let data = try? Data(contentsOf: fileURL),
              let snap = try? JSONDecoder().decode(SocialGraphSnapshot.self, from: data) else {
            return SocialGraphSnapshot()
        }
        return snap
    }

    func save(_ snapshot: SocialGraphSnapshot) {
        let fm = FileManager.default
        let dir = fileURL.deletingLastPathComponent()
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)

        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(snapshot) else { return }
        try? data.write(to: fileURL, options: [.atomic])
        try? fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: fileURL.path)
    }

    func makeInviteLink(
        name: String,
        githubHandle: String?,
        xHandle: String?,
        steamID: String?,
        agentHandle: String,
        activeWorld: String?
    ) -> String {
        var components = URLComponents()
        components.scheme = "capslock"
        components.host = "friend"
        var items: [URLQueryItem] = [
            URLQueryItem(name: "name", value: name),
            URLQueryItem(name: "agent", value: agentHandle)
        ]
        if let gh = githubHandle, !gh.isEmpty {
            items.append(URLQueryItem(name: "gh", value: gh))
        }
        if let x = xHandle, !x.isEmpty {
            items.append(URLQueryItem(name: "x", value: x))
        }
        if let steam = steamID, !steam.isEmpty {
            items.append(URLQueryItem(name: "steam", value: steam))
        }
        if let world = activeWorld, !world.isEmpty {
            items.append(URLQueryItem(name: "world", value: world))
        }
        components.queryItems = items
        return components.string ?? "capslock://friend?name=\(name)"
    }

    func parseInviteLink(_ raw: String) -> (friend: FriendPresence, agentHandle: String?)? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed),
              let scheme = url.scheme?.lowercased(),
              (scheme == "capslock" || scheme == "shift"),
              let comps = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
            return nil
        }

        let query = Dictionary(
            (comps.queryItems ?? []).compactMap { item -> (String, String)? in
                guard let val = item.value, !val.isEmpty else { return nil }
                return (item.name.lowercased(), val)
            },
            uniquingKeysWith: { first, _ in first }
        )

        let gh = sanitizeGitHubHandle(query["gh"])
        let x = sanitizeXHandle(query["x"])
        let steam = sanitizeSteamID(query["steam"])
        let world = query["world"]?.trimmingCharacters(in: .whitespacesAndNewlines)
        let rawName = query["name"]?.trimmingCharacters(in: .whitespacesAndNewlines)
        let name = (rawName?.isEmpty == false ? rawName! : nil) ?? gh ?? x ?? "CAPSLOCK Friend"
        let agent = query["agent"]?.trimmingCharacters(in: .whitespacesAndNewlines)

        let idKey = gh ?? x ?? steam ?? name.lowercased().replacingOccurrences(of: " ", with: "-")
        var platforms: [String] = ["CAPSLOCK"]
        if gh != nil { platforms.append("GH") }
        if x != nil { platforms.append("X") }
        if steam != nil { platforms.append("STEAM") }

        let activity: String
        if let world {
            activity = "Invited via CAPSLOCK · \(world)"
        } else if let x {
            activity = "Connected via CAPSLOCK · @\(x)"
        } else {
            activity = "Connected via CAPSLOCK Invite"
        }

        let friend = FriendPresence(
            id: "shift-\(idKey.lowercased())",
            name: name,
            initials: GitHubSocialService.initials(from: name),
            surface: steam != nil ? .steam : .spawn,
            activity: activity,
            joinURI: steam != nil ? "steam://friends/message/\(steam!)" : (gh != nil ? "https://github.com/\(gh!)" : nil),
            inParty: true,
            isSpeaking: false,
            tintHex: "teal",
            avatarURL: gh != nil ? "https://github.com/\(gh!).png?size=96" : nil,
            githubHandle: gh,
            xHandle: x,
            steamID: steam,
            playableURL: nil,
            playableTitle: world,
            sourcePlatforms: platforms,
            isOnline: true,
            isLiveDiscovered: true
        )
        return (friend, agent)
    }

    func makeXShareIntentURL(text: String) -> URL? {
        var components = URLComponents(string: "https://x.com/intent/post")
        components?.queryItems = [URLQueryItem(name: "text", value: text)]
        return components?.url
    }

    /// Parses either a newline/comma list of `@handles` OR a JSON array of handles / objects (`screen_name`, `username`, `handle`).
    func parseXHandlesImport(_ raw: String) -> [DiscoveredFriendCandidate] {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return [] }

        var handles: [(handle: String, name: String?)] = []

        if let data = trimmed.data(using: .utf8),
           let json = try? JSONSerialization.jsonObject(with: data) {
            if let arr = json as? [String] {
                handles = arr.map { ($0, nil) }
            } else if let arr = json as? [[String: Any]] {
                for obj in arr {
                    let h = (obj["username"] as? String)
                        ?? (obj["screen_name"] as? String)
                        ?? (obj["handle"] as? String)
                    let n = obj["name"] as? String
                    if let h { handles.append((h, n)) }
                }
            }
        }

        if handles.isEmpty {
            let tokens = trimmed
                .components(separatedBy: CharacterSet(charactersIn: ",\n\r\t "))
                .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
                .filter { !$0.isEmpty }
            handles = tokens.map { ($0, nil) }
        }

        var seen = Set<String>()
        var results: [DiscoveredFriendCandidate] = []
        for entry in handles {
            guard let clean = sanitizeXHandle(entry.handle),
                  !seen.contains(clean.lowercased()) else { continue }
            seen.insert(clean.lowercased())

            let display = (entry.name?.isEmpty == false) ? entry.name! : "@\(clean)"
            results.append(
                DiscoveredFriendCandidate(
                    id: "x-\(clean.lowercased())",
                    name: display,
                    initials: GitHubSocialService.initials(from: clean),
                    avatarURL: nil,
                    githubHandle: nil,
                    xHandle: clean,
                    steamID: nil,
                    activity: "X Mutual · x.com/\(clean)",
                    playableURL: nil,
                    playableTitle: nil,
                    joinURI: "https://x.com/\(clean)",
                    sourceLabel: "X Import",
                    surface: .spawn,
                    isOnline: true,
                    currentGameName: nil
                )
            )
        }
        return results
    }

    private func sanitizeXHandle(_ raw: String?) -> String? {
        guard let raw else { return nil }
        let stripped = raw
            .replacingOccurrences(of: "https://x.com/", with: "")
            .replacingOccurrences(of: "http://x.com/", with: "")
            .replacingOccurrences(of: "https://twitter.com/", with: "")
            .replacingOccurrences(of: "http://twitter.com/", with: "")
            .trimmingCharacters(in: CharacterSet(charactersIn: " @/\n\r\t"))
        guard !stripped.isEmpty, stripped.count <= 15 else { return nil }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_")
        guard stripped.unicodeScalars.allSatisfy({ allowed.contains($0) }) else { return nil }
        return stripped
    }

    private func sanitizeGitHubHandle(_ raw: String?) -> String? {
        guard let raw else { return nil }
        let stripped = raw.trimmingCharacters(in: CharacterSet(charactersIn: " @/\n\r\t"))
        guard !stripped.isEmpty, stripped.count <= 39 else { return nil }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-")
        guard stripped.unicodeScalars.allSatisfy({ allowed.contains($0) }) else { return nil }
        return stripped
    }

    private func sanitizeSteamID(_ raw: String?) -> String? {
        guard let raw else { return nil }
        let stripped = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard stripped.count == 17, stripped.allSatisfy(\.isASCII), stripped.allSatisfy(\.isNumber) else { return nil }
        return stripped
    }
}
