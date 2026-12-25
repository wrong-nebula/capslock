import Foundation

/// Real-time Cloudflare Durable Objects WebSocket client with AES-256-GCM E2EE.
/// Connects over `wss://<worker>/v1/room/<roomCode>/ws`, auto-reconnects with exponential backoff,
/// and supports encrypted squad chat, live presence, game invite pings, and cross-machine A2A relays.
@MainActor
final class PartyRelayService {
    private struct WireFrame: Codable, Sendable {
        let id: String
        let kind: String
        let roomId: String?
        let senderId: String?
        let senderName: String?
        let timestampMs: Int64?
        let encrypted: Bool?
        let ciphertext: String?
        let body: String?
        let surface: String?
        let activity: String?
        let targetUrl: String?
        let fromAgent: String?
        let toAgent: String?
        let peers: [PartyOnlinePeer]?
        let messages: [WireFrame]?
    }

    private struct EncryptedPayload: Codable, Sendable {
        let body: String
        let targetUrl: String?
        let fromAgent: String?
        let toAgent: String?
    }

    private let keychain = SocialKeychainService()
    private let encoder = JSONEncoder()
    private let decoder = JSONDecoder()

    private var webSocketTask: URLSessionWebSocketTask?
    private var receiveTask: Task<Void, Never>?
    private var heartbeatTask: Task<Void, Never>?
    private var reconnectTask: Task<Void, Never>?
    private var reconnectAttempt = 0
    private var manuallyDisconnected = false

    private(set) var peerID: String
    private(set) var config: PartyRoomConfig
    private(set) var roomKeyBase64URL: String
    private var displayName: String = "You"
    private var currentSurface: String = "desktop"
    private var currentActivity: String = "Online in CAPSLOCK"

    var onStateChanged: (@MainActor (PartyRelayConnectionState) -> Void)?
    var onMessageReceived: (@MainActor (PartyChatMessage) -> Void)?
    var onHistoryLoaded: (@MainActor ([PartyChatMessage]) -> Void)?
    var onPeersUpdated: (@MainActor ([PartyOnlinePeer]) -> Void)?
    var onIncomingPing: (@MainActor (PartyIncomingPing) -> Void)?
    var onRemoteAgentRelay: (@MainActor (String, String, String, String) -> Void)?

    private var configFileURL: URL {
        CapslockPaths.file("party_room.json")
    }

    private static let peerIDDefaultsKey = "gg.capslock.party.peerID"
    private static let roomKeyAccount = "party_room_e2ee_key"

    init() {
        if let savedPeer = UserDefaults.standard.string(forKey: Self.peerIDDefaultsKey), !savedPeer.isEmpty {
            peerID = savedPeer
        } else {
            let generated = "peer-\(UUID().uuidString.prefix(8).lowercased())"
            UserDefaults.standard.set(generated, forKey: Self.peerIDDefaultsKey)
            peerID = generated
        }

        if let data = try? Data(contentsOf: CapslockPaths.file("party_room.json")),
           var loaded = try? JSONDecoder().decode(PartyRoomConfig.self, from: data) {
            if loaded.relayBaseURL.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                loaded.relayBaseURL = PartyRoomConfig.defaultRelayBaseURL
                loaded.autoConnect = true
            }
            config = loaded
        } else {
            config = .default
        }

        if let savedKey = keychain.load(account: Self.roomKeyAccount),
           PartyE2EECrypto.symmetricKey(fromBase64URL: savedKey) != nil {
            roomKeyBase64URL = savedKey
        } else {
            let fresh = PartyE2EECrypto.generateRoomKeyBase64URL()
            _ = keychain.save(secret: fresh, account: Self.roomKeyAccount)
            roomKeyBase64URL = fresh
        }
    }

    func updateRoomConfig(roomCode: String, relayBaseURL: String, keyBase64URL: String? = nil, autoConnect: Bool = true) {
        config.roomCode = PartyE2EECrypto.normalizeRoomCode(roomCode)
        config.relayBaseURL = PartyE2EECrypto.sanitizeRelayURL(relayBaseURL) ?? ""
        config.autoConnect = autoConnect && !config.relayBaseURL.isEmpty

        if let keyBase64URL, PartyE2EECrypto.symmetricKey(fromBase64URL: keyBase64URL) != nil {
            roomKeyBase64URL = keyBase64URL
            _ = keychain.save(secret: keyBase64URL, account: Self.roomKeyAccount)
        }
        persistConfig()
    }

    func rotateRoomKey() -> String {
        let fresh = PartyE2EECrypto.generateRoomKeyBase64URL()
        roomKeyBase64URL = fresh
        _ = keychain.save(secret: fresh, account: Self.roomKeyAccount)
        return fresh
    }

    func inviteLink() -> String {
        PartyE2EECrypto.makeRoomInviteLink(
            roomCode: config.roomCode,
            keyBase64URL: roomKeyBase64URL,
            relayURL: config.relayBaseURL.isEmpty ? nil : config.relayBaseURL
        )
    }

    func connect(displayName: String, surface: String, activity: String) {
        self.displayName = displayName
        self.currentSurface = surface
        self.currentActivity = activity
        manuallyDisconnected = false

        guard let base = PartyE2EECrypto.sanitizeRelayURL(config.relayBaseURL) else {
            onStateChanged?(.localOnly)
            return
        }

        disconnectSocketOnly()
        onStateChanged?(reconnectAttempt == 0 ? .connecting : .reconnecting)

        var comps = URLComponents(string: "\(base)/v1/room/\(config.roomCode)/ws")
        var queryItems: [URLQueryItem] = [
            URLQueryItem(name: "peer", value: peerID),
            URLQueryItem(name: "name", value: displayName),
            URLQueryItem(name: "surface", value: surface),
            URLQueryItem(name: "activity", value: activity)
        ]
        if let authToken = PartyE2EECrypto.deriveRoomAuthToken(roomID: config.roomCode, keyBase64URL: roomKeyBase64URL) {
            queryItems.append(URLQueryItem(name: "auth", value: authToken))
        }
        comps?.queryItems = queryItems
        guard let url = comps?.url else {
            onStateChanged?(.localOnly)
            return
        }

        let task = URLSession.shared.webSocketTask(with: url)
        webSocketTask = task
        task.resume()
        startReceiveLoop(for: task)
        startHeartbeatLoop(for: task)
    }

    func disconnect() {
        manuallyDisconnected = true
        reconnectTask?.cancel()
        reconnectTask = nil
        disconnectSocketOnly()
        onStateChanged?(.localOnly)
    }

    func sendPresence(surface: String, activity: String) {
        currentSurface = surface
        currentActivity = activity
        guard webSocketTask != nil else { return }
        let frame = WireFrame(
            id: UUID().uuidString,
            kind: "presence",
            roomId: config.roomCode,
            senderId: peerID,
            senderName: displayName,
            timestampMs: Int64(Date().timeIntervalSince1970 * 1000),
            encrypted: false,
            ciphertext: nil,
            body: nil,
            surface: surface,
            activity: activity,
            targetUrl: nil,
            fromAgent: nil,
            toAgent: nil,
            peers: nil,
            messages: nil
        )
        sendWireFrame(frame)
    }

    @discardableResult
    func sendChat(body: String, kind: PartyMessageKind = .chat, targetUrl: String? = nil) -> PartyChatMessage {
        let clean = body.trimmingCharacters(in: .whitespacesAndNewlines)
        let msgID = UUID().uuidString
        let nowMs = Int64(Date().timeIntervalSince1970 * 1000)

        let payload = EncryptedPayload(body: clean, targetUrl: targetUrl, fromAgent: nil, toAgent: nil)
        let payloadJSON = (try? encoder.encode(payload)).flatMap { String(data: $0, encoding: .utf8) } ?? clean
        let ciphertext = PartyE2EECrypto.seal(plaintext: payloadJSON, roomID: config.roomCode, keyBase64URL: roomKeyBase64URL)

        let frame = WireFrame(
            id: msgID,
            kind: kind.rawValue,
            roomId: config.roomCode,
            senderId: peerID,
            senderName: displayName,
            timestampMs: nowMs,
            encrypted: ciphertext != nil,
            ciphertext: ciphertext,
            body: ciphertext == nil ? clean : nil,
            surface: currentSurface,
            activity: nil,
            targetUrl: ciphertext == nil ? targetUrl : nil,
            fromAgent: nil,
            toAgent: nil,
            peers: nil,
            messages: nil
        )
        sendWireFrame(frame)

        return PartyChatMessage(
            id: msgID,
            kind: kind,
            senderId: peerID,
            senderName: displayName,
            body: clean,
            targetUrl: targetUrl,
            timestampLabel: Self.formatTime(ms: nowMs),
            timestampMs: nowMs,
            isFromSelf: true,
            isEncrypted: ciphertext != nil
        )
    }

    func sendRemoteAgentRelay(fromHandle: String, toHandle: String, message: String, surface: String) {
        guard webSocketTask != nil else { return }
        let payload = EncryptedPayload(body: message, targetUrl: nil, fromAgent: fromHandle, toAgent: toHandle)
        let payloadJSON = (try? encoder.encode(payload)).flatMap { String(data: $0, encoding: .utf8) } ?? message
        let ciphertext = PartyE2EECrypto.seal(plaintext: payloadJSON, roomID: config.roomCode, keyBase64URL: roomKeyBase64URL)

        let frame = WireFrame(
            id: UUID().uuidString,
            kind: "agent_relay",
            roomId: config.roomCode,
            senderId: peerID,
            senderName: displayName,
            timestampMs: Int64(Date().timeIntervalSince1970 * 1000),
            encrypted: ciphertext != nil,
            ciphertext: ciphertext,
            body: ciphertext == nil ? message : nil,
            surface: surface,
            activity: nil,
            targetUrl: nil,
            fromAgent: fromHandle,
            toAgent: toHandle,
            peers: nil,
            messages: nil
        )
        sendWireFrame(frame)
    }

    private func sendWireFrame(_ frame: WireFrame) {
        guard let task = webSocketTask,
              let data = try? encoder.encode(frame),
              let text = String(data: data, encoding: .utf8) else {
            return
        }
        // Use Swift async `send` instead of Obj-C completion block so Swift 6 never asserts
        // @MainActor isolation on URLSession's background delegate queue.
        Task {
            try? await task.send(.string(text))
        }
    }

    private func startReceiveLoop(for task: URLSessionWebSocketTask) {
        receiveTask?.cancel()
        receiveTask = Task { [weak self] in
            while !Task.isCancelled {
                do {
                    let message = try await task.receive()
                    guard let self else { return }
                    self.reconnectAttempt = 0
                    self.onStateChanged?(.connected)

                    switch message {
                    case .string(let text):
                        self.handleIncomingText(text)
                    case .data(let data):
                        if let text = String(data: data, encoding: .utf8) {
                            self.handleIncomingText(text)
                        }
                    @unknown default:
                        break
                    }
                } catch {
                    guard let self else { return }
                    if !self.manuallyDisconnected && !Task.isCancelled {
                        self.scheduleReconnect()
                    }
                    return
                }
            }
        }
    }

    private func startHeartbeatLoop(for task: URLSessionWebSocketTask) {
        heartbeatTask?.cancel()
        heartbeatTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(25))
                guard !Task.isCancelled, let self, self.webSocketTask === task else { return }
                let hb = WireFrame(
                    id: "hb-\(Int(Date().timeIntervalSince1970))",
                    kind: "heartbeat",
                    roomId: self.config.roomCode,
                    senderId: self.peerID,
                    senderName: self.displayName,
                    timestampMs: Int64(Date().timeIntervalSince1970 * 1000),
                    encrypted: false,
                    ciphertext: nil,
                    body: nil,
                    surface: nil,
                    activity: nil,
                    targetUrl: nil,
                    fromAgent: nil,
                    toAgent: nil,
                    peers: nil,
                    messages: nil
                )
                self.sendWireFrame(hb)
            }
        }
    }

    private func scheduleReconnect() {
        disconnectSocketOnly()
        onStateChanged?(.reconnecting)
        let delaySec = min(15, 1 << min(reconnectAttempt, 4))
        reconnectAttempt += 1

        reconnectTask?.cancel()
        reconnectTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(delaySec))
            guard !Task.isCancelled, let self, !self.manuallyDisconnected else { return }
            self.connect(displayName: self.displayName, surface: self.currentSurface, activity: self.currentActivity)
        }
    }

    private func disconnectSocketOnly() {
        receiveTask?.cancel()
        receiveTask = nil
        heartbeatTask?.cancel()
        heartbeatTask = nil
        webSocketTask?.cancel(with: .goingAway, reason: nil)
        webSocketTask = nil
    }

    private func handleIncomingText(_ text: String) {
        guard let data = text.data(using: .utf8),
              let frame = try? decoder.decode(WireFrame.self, from: data) else {
            return
        }

        switch frame.kind {
        case "history":
            if let peers = frame.peers {
                onPeersUpdated?(peers)
            }
            if let rawMsgs = frame.messages {
                let decoded = rawMsgs.compactMap { decodeChatMessage($0) }
                onHistoryLoaded?(decoded)
            }
        case "peers":
            if let peers = frame.peers {
                onPeersUpdated?(peers)
            }
        case "chat", "ping":
            guard let msg = decodeChatMessage(frame) else { return }
            onMessageReceived?(msg)
            if msg.kind == .ping && !msg.isFromSelf {
                onIncomingPing?(
                    PartyIncomingPing(
                        id: msg.id,
                        senderName: msg.senderName,
                        message: msg.body,
                        targetUrl: msg.targetUrl,
                        receivedAt: Date()
                    )
                )
            }
        case "agent_relay":
            guard frame.senderId != peerID else { return }
            let decrypted = decryptPayload(frame)
            let fromAgent = decrypted.fromAgent ?? frame.fromAgent ?? "@\(frame.senderName ?? "friend")/agent"
            let toAgent = decrypted.toAgent ?? frame.toAgent ?? "@you/claude"
            let surface = frame.surface ?? "spawn"
            onRemoteAgentRelay?(fromAgent, toAgent, decrypted.body, surface)
        default:
            break
        }
    }

    private func decodeChatMessage(_ frame: WireFrame) -> PartyChatMessage? {
        guard frame.kind == "chat" || frame.kind == "ping" else { return nil }
        let decrypted = decryptPayload(frame)
        let ts = frame.timestampMs ?? Int64(Date().timeIntervalSince1970 * 1000)
        return PartyChatMessage(
            id: frame.id,
            kind: frame.kind == "ping" ? .ping : .chat,
            senderId: frame.senderId ?? "peer",
            senderName: frame.senderName ?? "Friend",
            body: decrypted.body,
            targetUrl: decrypted.targetUrl ?? frame.targetUrl,
            timestampLabel: Self.formatTime(ms: ts),
            timestampMs: ts,
            isFromSelf: frame.senderId == peerID,
            isEncrypted: frame.encrypted == true
        )
    }

    private func decryptPayload(_ frame: WireFrame) -> EncryptedPayload {
        if frame.encrypted == true, let ct = frame.ciphertext {
            if let opened = PartyE2EECrypto.open(ciphertextBase64: ct, roomID: config.roomCode, keyBase64URL: roomKeyBase64URL) {
                if let data = opened.data(using: .utf8),
                   let structured = try? decoder.decode(EncryptedPayload.self, from: data) {
                    return structured
                }
                return EncryptedPayload(body: opened, targetUrl: frame.targetUrl, fromAgent: frame.fromAgent, toAgent: frame.toAgent)
            }
            return EncryptedPayload(body: "🔒 Encrypted message (room key mismatch)", targetUrl: nil, fromAgent: frame.fromAgent, toAgent: frame.toAgent)
        }
        return EncryptedPayload(body: frame.body ?? "", targetUrl: frame.targetUrl, fromAgent: frame.fromAgent, toAgent: frame.toAgent)
    }

    private func persistConfig() {
        let fm = FileManager.default
        let dir = configFileURL.deletingLastPathComponent()
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        let enc = JSONEncoder()
        enc.outputFormatting = [.prettyPrinted, .sortedKeys]
        if let data = try? enc.encode(config) {
            try? data.write(to: configFileURL, options: [.atomic])
            try? fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: configFileURL.path)
        }
    }

    private static let timeFormatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "HH:mm"
        return f
    }()

    private static func formatTime(ms: Int64) -> String {
        timeFormatter.string(from: Date(timeIntervalSince1970: TimeInterval(ms) / 1000.0))
    }
}
