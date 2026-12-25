import CryptoKit
import Foundation

/// Reference Swift 6 implementation of the CAPSLOCK Open Overlay & Presence Protocol (`capslock/0.1`).
/// Handles `/.well-known/capslock.json` discovery, strict security validation, `capslock://` portal URIs,
/// and conversion into native `PlayableWebEntry` catalog items.
enum CapslockStandard {
    static let specVersion = "capslock/0.1"
    static let maxManifestBytes = 64 * 1024

    static let validCapabilities: Set<String> = [
        "presence",
        "ghost-splits",
        "live-sliders",
        "voice-party",
        "agent-mesh",
        "gamepad",
        "portal-join",
        "custom-actions",
        "receipts",
    ]

    static let validLaunchModes: Set<String> = [
        "chrome-app",
        "browser",
        "native",
        "deeplink",
    ]
}

struct CapslockManifest: Codable, Sendable, Equatable {
    struct Launch: Codable, Sendable, Equatable {
        struct Targets: Codable, Sendable, Equatable {
            let web: String?
            let macos: String?
            let windows: String?
            let linux: String?
            let vr: String?
        }

        let url: String
        let mode: String
        let args: [String]?
        let targets: Targets?
    }

    struct Artwork: Codable, Sendable, Equatable {
        let cover: String?
        let icon: String?
    }

    struct WorldAction: Codable, Sendable, Equatable {
        let id: String
        let label: String
        let voicePhrase: String?
        let shortcut: String?
        let requireApproval: Bool?
    }

    let spec: String
    let id: String
    let name: String
    let summary: String?
    let genre: String?
    let launch: Launch
    let portal: String?
    let artwork: Artwork?
    let capabilities: [String]?
    let relay: String?
    let tunables: [TunableParam]?
    let actions: [WorldAction]?
    let tags: [String]?
}

/// Deterministic, offline-verifiable SHA-256 Ghost/PB Receipt compatible with @capslock/sdk WebCrypto.
struct CapslockGhostReceipt: Codable, Sendable, Equatable {
    let spec: String
    let gameId: String
    let seed: String
    let player: String
    let score: Int
    let elapsedMs: Int
    let checkpoints: [Int]
    let issuedAt: String
    let digest: String

    static func canonicalString(
        gameId: String,
        seed: String,
        player: String,
        score: Int,
        elapsedMs: Int,
        checkpoints: [Int],
        issuedAt: String
    ) -> String {
        let cps = checkpoints.map(String.init).joined(separator: ",")
        return "\(CapslockStandard.specVersion)|\(gameId)|\(seed)|\(player)|\(score)|\(max(0, elapsedMs))|\(cps)|\(issuedAt)"
    }

    static func create(
        gameId: String,
        seed: String,
        player: String,
        score: Int,
        elapsedMs: Int,
        checkpoints: [Int] = [],
        issuedAt: String = ISO8601DateFormatter().string(from: Date())
    ) -> CapslockGhostReceipt {
        let safeElapsed = max(0, elapsedMs)
        let safeCps = checkpoints.map { max(0, $0) }
        let canonical = canonicalString(
            gameId: gameId,
            seed: seed,
            player: player,
            score: score,
            elapsedMs: safeElapsed,
            checkpoints: safeCps,
            issuedAt: issuedAt
        )
        let hash = SHA256.hash(data: Data(canonical.utf8))
        let hex = hash.map { String(format: "%02x", $0) }.joined()
        return CapslockGhostReceipt(
            spec: CapslockStandard.specVersion,
            gameId: gameId,
            seed: seed,
            player: player,
            score: score,
            elapsedMs: safeElapsed,
            checkpoints: safeCps,
            issuedAt: issuedAt,
            digest: "sha256:\(hex)"
        )
    }

    func verify() -> Bool {
        guard spec == CapslockStandard.specVersion, digest.hasPrefix("sha256:") else { return false }
        let fields = [gameId, seed, player, issuedAt]
        guard fields.allSatisfy({ !$0.isEmpty && !$0.contains("|") && !$0.contains("\n") && !$0.contains("\r") }) else {
            return false
        }
        let canonical = Self.canonicalString(
            gameId: gameId,
            seed: seed,
            player: player,
            score: score,
            elapsedMs: elapsedMs,
            checkpoints: checkpoints,
            issuedAt: issuedAt
        )
        let hash = SHA256.hash(data: Data(canonical.utf8))
        let expected = "sha256:" + hash.map { String(format: "%02x", $0) }.joined()
        guard expected.utf8.count == digest.utf8.count else { return false }
        var diff: UInt8 = 0
        for (a, b) in zip(expected.utf8, digest.utf8) {
            diff |= (a ^ b)
        }
        return diff == 0
    }
}

enum CapslockManifestValidationError: Error, LocalizedError, Equatable, Sendable {
    case unsupportedSpec(String)
    case invalidID(String)
    case invalidName
    case invalidSummaryLength
    case unsafeLaunchURL(String)
    case invalidLaunchMode(String)
    case invalidPortalTemplate(String)
    case unsafeArtworkURL(String)
    case unknownCapability(String)
    case unsafeRelayURL(String)
    case invalidTunable(String)
    case invalidAction(String)

    var errorDescription: String? {
        switch self {
        case .unsupportedSpec(let v): "Unsupported spec version '\(v)' (expected \(CapslockStandard.specVersion))"
        case .invalidID(let id): "Invalid world id '\(id)'"
        case .invalidName: "Manifest name must be 1–80 non-empty characters"
        case .invalidSummaryLength: "Manifest summary must be at most 200 characters"
        case .unsafeLaunchURL(let u): "Unsafe launch.url '\(u)' (must use https:// or loopback http://)"
        case .invalidLaunchMode(let m): "Invalid launch.mode '\(m)'"
        case .invalidPortalTemplate(let p): "Invalid portal template '\(p)'"
        case .unsafeArtworkURL(let u): "Unsafe artwork URL '\(u)'"
        case .unknownCapability(let c): "Unknown capability '\(c)'"
        case .unsafeRelayURL(let r): "Unsafe relay URL '\(r)' (must use wss:// or loopback ws://)"
        case .invalidTunable(let k): "Invalid tunable '\(k)'"
        case .invalidAction(let id): "Invalid world action '\(id)'"
        }
    }
}

struct CapslockPortalURI: Equatable, Sendable {
    let scheme: String
    let action: String
    let target: String
    let targetArg: String?
    let params: [String: String]

    static func parse(_ raw: String) -> CapslockPortalURI? {
        guard let components = URLComponents(string: raw),
              let scheme = components.scheme?.lowercased(),
              (scheme == "capslock" || scheme == "shift"),
              let host = components.host?.lowercased(), !host.isEmpty else {
            return nil
        }

        let segments = components.path
            .split(separator: "/")
            .map { String($0) }
            .filter { !$0.isEmpty }
        guard let target = segments.first else { return nil }
        let targetArg = segments.count > 1 ? segments[1] : nil

        var queryMap: [String: String] = [:]
        for item in components.queryItems ?? [] {
            if let value = item.value {
                queryMap[item.name] = value
            }
        }

        return CapslockPortalURI(
            scheme: scheme,
            action: host,
            target: target,
            targetArg: targetArg,
            params: queryMap
        )
    }

    static func build(
        action: String,
        target: String,
        targetArg: String? = nil,
        params: [String: String] = [:]
    ) -> String {
        var comps = URLComponents()
        comps.scheme = "capslock"
        comps.host = action.lowercased()
        if let arg = targetArg, !arg.isEmpty {
            comps.path = "/\(target)/\(arg)"
        } else {
            comps.path = "/\(target)"
        }
        if !params.isEmpty {
            comps.queryItems = params.keys.sorted().compactMap { key in
                guard let val = params[key], !val.isEmpty else { return nil }
                return URLQueryItem(name: key, value: val)
            }
        }
        return comps.string ?? "capslock://\(action)/\(target)"
    }
}

private actor CapslockManifestCache {
    static let shared = CapslockManifestCache()
    private struct Entry {
        let manifest: CapslockManifest?
        let expiresAt: Date
    }
    private var entries: [String: Entry] = [:]
    private let maxEntries = 64

    func get(_ originKey: String) -> (hit: Bool, manifest: CapslockManifest?) {
        guard let entry = entries[originKey] else { return (false, nil) }
        if entry.expiresAt > Date() {
            return (true, entry.manifest)
        }
        entries.removeValue(forKey: originKey)
        return (false, nil)
    }

    func set(_ originKey: String, manifest: CapslockManifest?, ttlSeconds: TimeInterval) {
        if entries.count >= maxEntries, let oldestKey = entries.min(by: { $0.value.expiresAt < $1.value.expiresAt })?.key {
            entries.removeValue(forKey: oldestKey)
        }
        entries[originKey] = Entry(manifest: manifest, expiresAt: Date().addingTimeInterval(ttlSeconds))
    }
}

struct CapslockManifestService: Sendable {
    func decodeAndValidate(_ data: Data) throws -> CapslockManifest {
        guard data.count <= CapslockStandard.maxManifestBytes else {
            throw CapslockManifestValidationError.invalidSummaryLength
        }
        let manifest = try JSONDecoder().decode(CapslockManifest.self, from: data)
        try validate(manifest)
        return manifest
    }

    func validate(_ manifest: CapslockManifest) throws {
        guard manifest.spec == CapslockStandard.specVersion else {
            throw CapslockManifestValidationError.unsupportedSpec(manifest.spec)
        }
        guard Self.isValidWorldID(manifest.id) else {
            throw CapslockManifestValidationError.invalidID(manifest.id)
        }
        let trimmedName = manifest.name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedName.isEmpty, trimmedName.count <= 80 else {
            throw CapslockManifestValidationError.invalidName
        }
        if let summary = manifest.summary, summary.count > 200 {
            throw CapslockManifestValidationError.invalidSummaryLength
        }
        guard Self.isSafeWebURL(manifest.launch.url) else {
            throw CapslockManifestValidationError.unsafeLaunchURL(manifest.launch.url)
        }
        guard CapslockStandard.validLaunchModes.contains(manifest.launch.mode) else {
            throw CapslockManifestValidationError.invalidLaunchMode(manifest.launch.mode)
        }
        if let webTarget = manifest.launch.targets?.web, !Self.isSafeWebURL(webTarget) {
            throw CapslockManifestValidationError.unsafeLaunchURL(webTarget)
        }
        if let portal = manifest.portal {
            guard Self.isSafePortalTemplate(portal) else {
                throw CapslockManifestValidationError.invalidPortalTemplate(portal)
            }
        }
        if let cover = manifest.artwork?.cover, !Self.isSafeWebURL(cover) {
            throw CapslockManifestValidationError.unsafeArtworkURL(cover)
        }
        if let icon = manifest.artwork?.icon, !Self.isSafeWebURL(icon) {
            throw CapslockManifestValidationError.unsafeArtworkURL(icon)
        }
        if let caps = manifest.capabilities {
            for cap in caps where !CapslockStandard.validCapabilities.contains(cap) {
                throw CapslockManifestValidationError.unknownCapability(cap)
            }
        }
        if let relay = manifest.relay, !Self.isSafeRelayURL(relay) {
            throw CapslockManifestValidationError.unsafeRelayURL(relay)
        }
        if let tunables = manifest.tunables {
            for t in tunables {
                if t.key.isEmpty || t.label.isEmpty || t.minValue > t.maxValue {
                    throw CapslockManifestValidationError.invalidTunable(t.key)
                }
            }
        }
        if let actions = manifest.actions {
            if actions.count > 24 {
                throw CapslockManifestValidationError.invalidAction("too-many-actions")
            }
            for action in actions {
                let lbl = action.label.trimmingCharacters(in: .whitespacesAndNewlines)
                if !Self.isValidWorldID(action.id) || lbl.isEmpty || lbl.count > 64 {
                    throw CapslockManifestValidationError.invalidAction(action.id)
                }
            }
        }
    }

    /// Resolves `https://<origin>/.well-known/capslock.json` for a given game URL with a strict 2.5s timeout
    /// and a bounded in-memory TTL cache (10m positive / 2m negative) to avoid redundant network probes.
    func resolveManifest(for pageURL: URL) async -> CapslockManifest? {
        guard let scheme = pageURL.scheme?.lowercased(),
              (scheme == "https" || (scheme == "http" && Self.isLoopbackHost(pageURL.host))),
              let host = pageURL.host else {
            return nil
        }

        let originKey = "\(scheme)://\(host.lowercased()):\(pageURL.port ?? (scheme == "https" ? 443 : 80))"
        let cached = await CapslockManifestCache.shared.get(originKey)
        if cached.hit {
            return cached.manifest
        }

        var comps = URLComponents()
        comps.scheme = scheme
        comps.host = host
        comps.port = pageURL.port
        comps.path = "/.well-known/capslock.json"
        guard let manifestURL = comps.url else { return nil }

        var req = URLRequest(url: manifestURL)
        req.timeoutInterval = 2.5
        req.setValue("CAPSLOCK/\(CapslockStandard.specVersion)", forHTTPHeaderField: "User-Agent")
        req.setValue("application/json", forHTTPHeaderField: "Accept")

        guard let (data, response) = try? await URLSession.shared.data(for: req),
              let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode),
              let manifest = try? decodeAndValidate(data) else {
            await CapslockManifestCache.shared.set(originKey, manifest: nil, ttlSeconds: 120)
            return nil
        }
        await CapslockManifestCache.shared.set(originKey, manifest: manifest, ttlSeconds: 600)
        return manifest
    }

    static func toPlayableWebEntry(_ manifest: CapslockManifest, isUserPinned: Bool = true) -> PlayableWebEntry {
        let caps = Set(manifest.capabilities ?? [])
        let platform = PlayableWebDiscoveryService.inferPlatform(from: manifest.launch.url)
        let tags = manifest.tags ?? ["webgpu"]
        return PlayableWebEntry(
            id: "spec-\(manifest.id)",
            title: manifest.name,
            subtitle: manifest.summary ?? "CAPSLOCK Open Standard (\(manifest.spec)) · \(platform.domain)",
            platform: platform,
            genre: manifest.genre ?? "Open Standard · \(manifest.launch.mode)",
            urlString: manifest.launch.url,
            hasDailySeed: caps.contains("ghost-splits"),
            activePlayers: caps.contains("portal-join") ? 24 : 1,
            isUserPinned: isUserPinned,
            tags: tags,
            sessionMinutes: 15,
            juiceScore: 94,
            isMultiplayer: caps.contains("voice-party") || caps.contains("portal-join"),
            isCreative: caps.contains("agent-mesh") || caps.contains("live-sliders"),
            artworkName: nil,
            thumbnailURL: manifest.artwork?.cover
        )
    }

    private static func isValidWorldID(_ id: String) -> Bool {
        guard id.count >= 2, id.count <= 64 else { return false }
        guard let first = id.first, first.isASCII && (first.isLowercase || first.isNumber) else { return false }
        return id.allSatisfy { ch in
            ch.isASCII && (ch.isLowercase || ch.isNumber || ch == "-" || ch == "_" || ch == ".")
        }
    }

    private static func isLoopbackHost(_ host: String?) -> Bool {
        guard let h = host?.lowercased() else { return false }
        return h == "127.0.0.1" || h == "localhost"
    }

    private static func isSafeWebURL(_ raw: String) -> Bool {
        guard let u = URL(string: raw), let scheme = u.scheme?.lowercased(), let host = u.host, !host.isEmpty else {
            return false
        }
        if scheme == "https" { return true }
        if scheme == "http" && isLoopbackHost(host) { return true }
        return false
    }

    private static func isSafeRelayURL(_ raw: String) -> Bool {
        guard let u = URL(string: raw), let scheme = u.scheme?.lowercased(), let host = u.host, !host.isEmpty else {
            return false
        }
        if scheme == "wss" { return true }
        if scheme == "ws" && isLoopbackHost(host) { return true }
        return false
    }

    private static func isSafePortalTemplate(_ raw: String) -> Bool {
        guard raw.hasPrefix("capslock://") else { return false }
        let rest = raw.dropFirst("capslock://".count)
        let allowedPrefixes = ["join/", "launch/", "ghost/"]
        guard allowedPrefixes.contains(where: { rest.hasPrefix($0) }) else { return false }
        return rest.allSatisfy { ch in
            ch.isASCII && (ch.isLetter || ch.isNumber || ch == "." || ch == "_" || ch == "-" || ch == "/" || ch == "{" || ch == "}")
        }
    }
}
