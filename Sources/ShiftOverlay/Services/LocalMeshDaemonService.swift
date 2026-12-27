import Foundation
import Network

/// Embedded local-only HTTP daemon bound strictly to 127.0.0.1, on port 1337 when it is free and 4820 otherwise.
/// Powers:
/// 1. Local Agent Mesh & CLI (`/v1/state`, `/v1/relay`, `/v1/agent/progress`, `/v1/voice`)
/// 2. Cross-Platform Live-Ops & Async Multiplayer (`/v1/live/session`, `/v1/live/telemetry`,
///    `/v1/live/run`, `/v1/live/ghosts`, `/v1/live/params`, `/v1/live/params/push`, `/v1/live/challenge`)
/// Includes CORS + Private Network Access headers so browser games (clay.now, spawn.co,
/// opengame.io, astrocade.com, remix.gg, localhost) connect seamlessly to Shift.app.
final class LocalMeshDaemonService: @unchecked Sendable {
    struct SpecResponse: Codable, Sendable {
        let ok: Bool
        let spec: String
        let client: String
        let port: UInt16
        let capabilities: [String]
        let sdkURL: String
    }

    struct StateResponse: Codable, Sendable {
        let ok: Bool
        let port: UInt16
        let activeSurface: String
        let frontmostApp: String
        let activeAgents: Int
        let pendingApprovals: Int
        let partySummary: String
    }

    struct RelayRequest: Codable, Sendable {
        let from: String
        let to: String
        let message: String
    }

    struct ProgressRequest: Codable, Sendable {
        let agent: String
        let progress: Double
        let task: String
    }

    struct VoiceRequest: Codable, Sendable {
        let utterance: String
    }

    struct LiveSessionRequest: Codable, Sendable {
        let gameId: String
        let title: String
        let platform: String?
        let url: String?
        let seed: String?
        let tunables: [TunableParam]?
    }

    struct LiveTelemetryRequest: Codable, Sendable {
        let gameId: String
        let score: Int
        let elapsedMs: Int
        let deltaMs: Int?
        let state: String?
        let rivalName: String?
        let checkpoint: String?
        let speedKmh: Double?
    }

    struct LiveRunRequest: Codable, Sendable {
        let gameId: String
        let seed: String?
        let playerName: String?
        let score: Int
        let elapsedMs: Int
        let ghostHash: String?
        let checkpoints: [Int]?
    }

    struct LiveParamsResponse: Codable, Sendable {
        let ok: Bool
        let gameId: String
        let version: Int
        let params: [String: Double]
        var actions: [QueuedAction]? = nil
    }

    struct QueuedAction: Codable, Sendable, Equatable {
        let actionId: String
        let issuedAtMs: Int
    }

    struct LiveActionRequest: Codable, Sendable {
        let gameId: String
        let actionId: String
    }

    struct LivePresenceRequest: Codable, Sendable {
        let gameId: String
        let world: String
        let activity: String
        let partySize: Int?
        let partyMax: Int?
        let joinable: Bool?
        let portalURI: String?
    }

    struct LiveParamsPushRequest: Codable, Sendable {
        let gameId: String
        let patch: [String: Double]
        let proposedBy: String?
        let reason: String?
        let requireApproval: Bool?
    }

    struct LiveChallengeRequest: Codable, Sendable {
        let friendId: String
        let gameId: String
        let seed: String?
        let ghostHash: String?
        let deepLink: String?
    }

    static let preferredPort: UInt16 = 1337
    /// Tried in order. 4820 was the only port before 1337, so older games and tools still look there.
    static let candidatePorts: [UInt16] = [preferredPort, 4820]

    private let candidates: [UInt16]
    private let portLock = NSLock()
    private var boundPort: UInt16
    private var cachedSpec: (port: UInt16, body: String)?

    /// The port in use, or the first choice until the daemon is listening.
    var port: UInt16 {
        portLock.withLock { boundPort }
    }

    init(candidatePorts: [UInt16] = LocalMeshDaemonService.candidatePorts) {
        candidates = candidatePorts
        boundPort = candidatePorts.first ?? Self.preferredPort
    }

    /// Only touched on `queue`.
    private var listener: NWListener?
    private let queue = DispatchQueue(label: "gg.capslock.local.daemon", qos: .utility)
    private let decoder = JSONDecoder()
    private let encoder = JSONEncoder()
    private let sdkCacheLock = NSLock()
    private var cachedSDKJS: String?
    private let actionQueueLock = NSLock()
    private var queuedActionsByGame: [String: [QueuedAction]] = [:]
    private static let staticUnchangedResponse: String =
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, Authorization\r\nAccess-Control-Allow-Private-Network: true\r\nContent-Length: 28\r\nConnection: close\r\n\r\n{\"ok\":true,\"unchanged\":true}"
    private var cachedSpecResponse: String {
        portLock.lock()
        defer { portLock.unlock() }
        let port = boundPort
        if let cachedSpec, cachedSpec.port == port { return cachedSpec.body }
        let specInfo = SpecResponse(
            ok: true,
            spec: CapslockStandard.specVersion,
            client: "Capslock.app",
            port: port,
            capabilities: Array(CapslockStandard.validCapabilities).sorted(),
            sdkURL: "http://127.0.0.1:\(port)/v1/sdk/capslock-live.js"
        )
        let body = encodeJSON(specInfo)
        cachedSpec = (port, body)
        return body
    }
    private static let staticOKJSONResponse: String =
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, Authorization\r\nAccess-Control-Allow-Private-Network: true\r\nContent-Length: 11\r\nConnection: close\r\n\r\n{\"ok\":true}"
    private static let staticNotFoundResponse: String =
        "HTTP/1.1 404 Not Found\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, Authorization\r\nAccess-Control-Allow-Private-Network: true\r\nContent-Length: 36\r\nConnection: close\r\n\r\n{\"ok\":false,\"error\":\"Unknown route\"}"
    private static let staticPreflightResponse: String =
        "HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, Authorization\r\nAccess-Control-Allow-Private-Network: true\r\nAccess-Control-Max-Age: 86400\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"

    var onGetState: (@MainActor () -> StateResponse)?
    var onRelay: (@MainActor (RelayRequest) -> String)?
    var onProgress: (@MainActor (ProgressRequest) -> String)?
    var onVoice: (@MainActor (VoiceRequest) -> String)?
    var onLiveSession: (@MainActor (LiveSessionRequest) -> LiveParamsResponse)?
    var onLiveTelemetry: (@MainActor (LiveTelemetryRequest) -> Void)?
    var onLiveRun: (@MainActor (LiveRunRequest) -> String)?
    var onGetLiveGhosts: (@MainActor (String?, String?) -> [GhostRun])?
    var onGetLiveParams: (@MainActor (String?) -> LiveParamsResponse)?
    var onLiveParamsPush: (@MainActor (LiveParamsPushRequest) -> String)?
    var onLiveChallenge: (@MainActor (LiveChallengeRequest) -> String)?
    var onLivePresence: (@MainActor (LivePresenceRequest) -> Void)?
    var onListeningChanged: (@MainActor (Bool) -> Void)?

    func enqueueAction(gameId: String, actionId: String) {
        let item = QueuedAction(actionId: actionId, issuedAtMs: Int(Date().timeIntervalSince1970 * 1000))
        actionQueueLock.lock()
        var list = queuedActionsByGame[gameId] ?? []
        if list.count >= 32 { list.removeFirst(list.count - 31) }
        list.append(item)
        queuedActionsByGame[gameId] = list
        actionQueueLock.unlock()
    }

    private func drainQueuedActions(for gameId: String) -> [QueuedAction] {
        actionQueueLock.lock()
        let items = queuedActionsByGame.removeValue(forKey: gameId) ?? []
        actionQueueLock.unlock()
        return items
    }

    func start() {
        queue.async { [self] in
            guard listener == nil else { return }
            listen(on: candidates[...])
        }
    }

    func stop() {
        queue.async { [self] in
            listener?.cancel()
            listener = nil
            notifyListening(false)
        }
    }

    /// Takes the first free port. Runs on `queue`.
    private func listen(on ports: ArraySlice<UInt16>) {
        guard let candidate = ports.first, let endpointPort = NWEndpoint.Port(rawValue: candidate) else {
            notifyListening(false)
            return
        }
        let rest = ports.dropFirst()

        // macOS lets us bind 127.0.0.1 even while another server holds the same port on every
        // interface, which would quietly steal that server's local traffic. So ask first.
        guard !Self.isPortInUse(candidate) else {
            listen(on: rest)
            return
        }

        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: endpointPort)
        guard let newListener = try? NWListener(using: params) else {
            listen(on: rest)
            return
        }
        listener = newListener
        newListener.stateUpdateHandler = { [weak self, weak newListener] state in
            guard let self, let newListener, self.listener === newListener else { return }
            switch state {
            case .ready:
                self.portLock.withLock { self.boundPort = candidate }
                self.notifyListening(true)
            case .failed:
                newListener.cancel()
                self.listener = nil
                self.listen(on: rest)
            default:
                break
            }
        }
        newListener.newConnectionHandler = { [weak self] connection in
            self?.handleConnection(connection)
        }
        newListener.start(queue: queue)
    }

    private func notifyListening(_ online: Bool) {
        Task { @MainActor in onListeningChanged?(online) }
    }

    /// True when anything on this Mac already answers on the port, over IPv4 or IPv6.
    static func isPortInUse(_ port: UInt16) -> Bool {
        var v4 = sockaddr_in()
        v4.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        v4.sin_family = sa_family_t(AF_INET)
        v4.sin_port = port.bigEndian
        v4.sin_addr.s_addr = UInt32(0x7F00_0001).bigEndian

        var v6 = sockaddr_in6()
        v6.sin6_len = UInt8(MemoryLayout<sockaddr_in6>.size)
        v6.sin6_family = sa_family_t(AF_INET6)
        v6.sin6_port = port.bigEndian
        v6.sin6_addr = in6addr_loopback

        return canConnect(v4, family: AF_INET) || canConnect(v6, family: AF_INET6)
    }

    private static func canConnect<Address>(_ address: Address, family: Int32) -> Bool {
        let fd = socket(family, SOCK_STREAM, 0)
        guard fd >= 0 else { return false }
        defer { close(fd) }
        _ = fcntl(fd, F_SETFL, O_NONBLOCK)
        let result = withUnsafePointer(to: address) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                connect(fd, $0, socklen_t(MemoryLayout<Address>.size))
            }
        }
        if result == 0 { return true }
        guard errno == EINPROGRESS else { return false }
        var poller = pollfd(fd: fd, events: Int16(POLLOUT), revents: 0)
        guard poll(&poller, 1, 200) > 0 else { return false }
        var failure: Int32 = 0
        var length = socklen_t(MemoryLayout<Int32>.size)
        getsockopt(fd, SOL_SOCKET, SO_ERROR, &failure, &length)
        return failure == 0
    }

    private func handleConnection(_ connection: NWConnection) {
        connection.start(queue: queue)
        connection.receive(minimumIncompleteLength: 1, maximumLength: 131_072) { [weak self] data, _, _, _ in
            guard let self, let data, let raw = String(data: data, encoding: .utf8) else {
                connection.cancel()
                return
            }
            Task {
                let response = await self.routeHTTP(raw)
                let responseData = Data(response.utf8)
                connection.send(content: responseData, completion: .contentProcessed { _ in
                    connection.cancel()
                })
            }
        }
    }

    func routeHTTP(_ raw: String) async -> String {
        // Fast native Substring split (avoids NSString array bridging on hot telemetry packets)
        let headerPart: Substring
        let bodyPart: Substring
        if let sep = raw.range(of: "\r\n\r\n") {
            headerPart = raw[..<sep.lowerBound]
            bodyPart = raw[sep.upperBound...]
        } else {
            headerPart = raw[...]
            bodyPart = ""
        }

        let firstLineEnd = headerPart.firstIndex(of: "\r") ?? headerPart.firstIndex(of: "\n") ?? headerPart.endIndex
        let requestLine = headerPart[..<firstLineEnd].split(separator: " ", maxSplits: 2)
        guard requestLine.count >= 2 else {
            return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Malformed HTTP"}"#)
        }

        let method = requestLine[0]
        // CORS + Private Network Access Preflight (zero-alloc static response)
        if method == "OPTIONS" {
            return Self.staticPreflightResponse
        }

        let rawTarget = requestLine[1]
        let path: Substring
        let queryItems: [URLQueryItem]
        if let qIdx = rawTarget.firstIndex(of: "?") {
            path = rawTarget[..<qIdx]
            queryItems = URLComponents(string: "http://127.0.0.1\(rawTarget)")?.queryItems ?? []
        } else {
            path = rawTarget
            queryItems = []
        }

        // CAPSLOCK Open Standard discovery endpoint (pre-serialized zero-alloc response)
        if method == "GET", (path == "/v1/spec" || path == "/.well-known/capslock.json") {
            return cachedSpecResponse
        }

        // Serve capslock-live.js (and legacy /v1/sdk/shift-live.js alias) from RAM cache
        if method == "GET", (path == "/v1/sdk/capslock-live.js" || path == "/v1/sdk/shift-live.js") {
            if let js = loadCachedSDKJS() {
                return rawResponse(status: "200 OK", contentType: "application/javascript; charset=utf-8", body: js)
            }
            return jsonResponse(status: "404 Not Found", body: #"{"ok":false,"error":"capslock-live.js not found"}"#)
        }

        // Core Daemon Routes
        if method == "GET", path == "/health" || path == "/v1/state" {
            let state = await MainActor.run {
                onGetState?() ?? StateResponse(
                    ok: true, port: port, activeSurface: "desktop",
                    frontmostApp: "CAPSLOCK", activeAgents: 0, pendingApprovals: 0, partySummary: "Solo"
                )
            }
            return encodeJSON(state)
        }

        let bodyData = Data(bodyPart.utf8)

        if method == "POST", path == "/v1/relay" {
            guard let req = try? decoder.decode(RelayRequest.self, from: bodyData) else {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Expected {from,to,message}"}"#)
            }
            let result = await MainActor.run { onRelay?(req) ?? "Queued" }
            return jsonResponse(status: "200 OK", body: #"{"ok":true,"status":"\#(escapeJSON(result))"}"#)
        }

        if method == "POST", path == "/v1/agent/progress" {
            guard let req = try? decoder.decode(ProgressRequest.self, from: bodyData) else {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Expected {agent,progress,task}"}"#)
            }
            let result = await MainActor.run { onProgress?(req) ?? "Updated" }
            return jsonResponse(status: "200 OK", body: #"{"ok":true,"status":"\#(escapeJSON(result))"}"#)
        }

        if method == "POST", path == "/v1/voice" {
            guard let req = try? decoder.decode(VoiceRequest.self, from: bodyData) else {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Expected {utterance}"}"#)
            }
            let result = await MainActor.run { onVoice?(req) ?? "Executed" }
            return jsonResponse(status: "200 OK", body: #"{"ok":true,"status":"\#(escapeJSON(result))"}"#)
        }

        // Cross-Platform Live-Ops & Async Multiplayer Routes (/v1/live/*)
        if method == "POST", path == "/v1/live/session" {
            guard let req = try? decoder.decode(LiveSessionRequest.self, from: bodyData),
                  !req.gameId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Expected {gameId,title,...}"}"#)
            }
            let resp = await MainActor.run {
                onLiveSession?(req) ?? LiveParamsResponse(ok: true, gameId: req.gameId, version: 1, params: [:])
            }
            return encodeJSON(resp)
        }

        if method == "POST", path == "/v1/live/telemetry" {
            guard let req = try? decoder.decode(LiveTelemetryRequest.self, from: bodyData),
                  !req.gameId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Expected {gameId,score,elapsedMs}"}"#)
            }
            await MainActor.run { onLiveTelemetry?(req) }
            return Self.staticOKJSONResponse
        }

        if method == "POST", path == "/v1/live/run" {
            guard let req = try? decoder.decode(LiveRunRequest.self, from: bodyData),
                  !req.gameId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Expected {gameId,score,elapsedMs}"}"#)
            }
            let result = await MainActor.run { onLiveRun?(req) ?? "Recorded" }
            return jsonResponse(status: "200 OK", body: #"{"ok":true,"status":"\#(escapeJSON(result))"}"#)
        }

        if method == "GET", path == "/v1/live/ghosts" {
            let gameId = queryItems.first(where: { $0.name == "gameId" })?.value
            let seed = queryItems.first(where: { $0.name == "seed" })?.value
            let ghosts = await MainActor.run { onGetLiveGhosts?(gameId, seed) ?? [] }
            return encodeJSON(ghosts)
        }

        if method == "GET", path == "/v1/live/params" {
            let gameId = queryItems.first(where: { $0.name == "gameId" })?.value
            let sinceVersion = queryItems.first(where: { $0.name == "sinceVersion" })?.value.flatMap(Int.init)
            var resp = await MainActor.run {
                onGetLiveParams?(gameId) ?? LiveParamsResponse(ok: true, gameId: gameId ?? "", version: 0, params: [:])
            }
            let targetID = (gameId?.isEmpty == false) ? gameId! : resp.gameId
            let pendingActions = drainQueuedActions(for: targetID)
            if let since = sinceVersion, since == resp.version, pendingActions.isEmpty {
                return Self.staticUnchangedResponse
            }
            if !pendingActions.isEmpty {
                resp.actions = pendingActions
            }
            return encodeJSON(resp)
        }

        if method == "POST", path == "/v1/live/action" {
            guard let req = try? decoder.decode(LiveActionRequest.self, from: bodyData),
                  !req.gameId.isEmpty, !req.actionId.isEmpty else {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Expected {gameId,actionId}"}"#)
            }
            enqueueAction(gameId: req.gameId, actionId: req.actionId)
            return Self.staticOKJSONResponse
        }

        if method == "POST", path == "/v1/live/presence" {
            guard let req = try? decoder.decode(LivePresenceRequest.self, from: bodyData),
                  !req.gameId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  !req.world.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  !req.activity.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Expected {gameId,world,activity}"}"#)
            }
            if let portal = req.portalURI, CapslockPortalURI.parse(portal) == nil {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Unsafe portalURI"}"#)
            }
            await MainActor.run { onLivePresence?(req) }
            return Self.staticOKJSONResponse
        }

        if method == "POST", path == "/v1/live/params/push" {
            guard let req = try? decoder.decode(LiveParamsPushRequest.self, from: bodyData),
                  !req.gameId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  !req.patch.isEmpty else {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Expected {gameId,patch}"}"#)
            }
            let result = await MainActor.run { onLiveParamsPush?(req) ?? "Applied" }
            return jsonResponse(status: "200 OK", body: #"{"ok":true,"status":"\#(escapeJSON(result))"}"#)
        }

        if method == "POST", path == "/v1/live/challenge" {
            guard let req = try? decoder.decode(LiveChallengeRequest.self, from: bodyData) else {
                return jsonResponse(status: "400 Bad Request", body: #"{"ok":false,"error":"Expected {friendId,gameId}"}"#)
            }
            let result = await MainActor.run { onLiveChallenge?(req) ?? "Sent" }
            return jsonResponse(status: "200 OK", body: #"{"ok":true,"status":"\#(escapeJSON(result))"}"#)
        }

        return Self.staticNotFoundResponse
    }

    private func loadCachedSDKJS() -> String? {
        sdkCacheLock.lock()
        if let cached = cachedSDKJS {
            sdkCacheLock.unlock()
            return cached
        }
        sdkCacheLock.unlock()

        let candidates: [String] = [
            Bundle.main.resourceURL?.appendingPathComponent("web-sdk/capslock-live.js").path,
            URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
                .appendingPathComponent("web-sdk/capslock-live.js").path
        ].compactMap { $0 }
        for sdkPath in candidates {
            if let js = try? String(contentsOfFile: sdkPath, encoding: .utf8) {
                sdkCacheLock.lock()
                cachedSDKJS = js
                sdkCacheLock.unlock()
                return js
            }
        }
        return nil
    }

    private func encodeJSON<T: Encodable>(_ value: T) -> String {
        if let encoded = try? encoder.encode(value),
           let str = String(data: encoded, encoding: .utf8) {
            return jsonResponse(status: "200 OK", body: str)
        }
        return jsonResponse(status: "500 Internal Server Error", body: #"{"ok":false,"error":"Encoding failed"}"#)
    }

    private func corsPreflightResponse() -> String {
        [
            "HTTP/1.1 204 No Content",
            "Access-Control-Allow-Origin: *",
            "Access-Control-Allow-Methods: GET, POST, OPTIONS",
            "Access-Control-Allow-Headers: Content-Type, Authorization",
            "Access-Control-Allow-Private-Network: true",
            "Access-Control-Max-Age: 86400",
            "Content-Length: 0",
            "Connection: close",
            "",
            ""
        ].joined(separator: "\r\n")
    }

    private func jsonResponse(status: String, body: String) -> String {
        rawResponse(status: status, contentType: "application/json", body: body)
    }

    private func rawResponse(status: String, contentType: String, body: String) -> String {
        let len = body.utf8.count
        return "HTTP/1.1 \(status)\r\nContent-Type: \(contentType)\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, Authorization\r\nAccess-Control-Allow-Private-Network: true\r\nContent-Length: \(len)\r\nConnection: close\r\n\r\n\(body)"
    }

    private func escapeJSON(_ s: String) -> String {
        // Zero-allocation fast path when no JSON-escaped characters are present
        let needsEscape = s.unicodeScalars.contains { scalar in
            scalar == "\\" || scalar == "\"" || scalar.value < 0x20
        }
        if !needsEscape { return s }

        var out = ""
        out.reserveCapacity(s.count + 8)
        for scalar in s.unicodeScalars {
            switch scalar {
            case "\\": out += "\\\\"
            case "\"": out += "\\\""
            case "\n": out += "\\n"
            case "\r": out += "\\r"
            case "\t": out += "\\t"
            default:
                if scalar.value < 0x20 {
                    out += String(format: "\\u%04x", scalar.value)
                } else {
                    out.unicodeScalars.append(scalar)
                }
            }
        }
        return out
    }
}
