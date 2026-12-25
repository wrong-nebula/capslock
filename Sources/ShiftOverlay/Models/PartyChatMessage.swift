import Foundation

enum PartyRelayConnectionState: String, Sendable {
    case localOnly = "LOCAL ROOM"
    case connecting = "CONNECTING"
    case connected = "E2EE LIVE"
    case reconnecting = "RECONNECTING"
}

enum PartyMessageKind: String, Codable, Sendable {
    case chat
    case ping
    case agentRelay = "agent_relay"
    case system
}

struct PartyChatMessage: Identifiable, Codable, Sendable, Equatable {
    let id: String
    let kind: PartyMessageKind
    let senderId: String
    let senderName: String
    let body: String
    let targetUrl: String?
    let timestampLabel: String
    let timestampMs: Int64
    let isFromSelf: Bool
    let isEncrypted: Bool
}

struct PartyOnlinePeer: Identifiable, Codable, Sendable, Equatable {
    let peerId: String
    let name: String
    let surface: String
    let activity: String
    let publicKey: String?

    var id: String { peerId }
}

struct PartyIncomingPing: Identifiable, Sendable, Equatable {
    let id: String
    let senderName: String
    let message: String
    let targetUrl: String?
    let receivedAt: Date
}

struct PartyRoomConfig: Codable, Sendable, Equatable {
    var roomCode: String
    var relayBaseURL: String
    var autoConnect: Bool

    static let defaultRelayBaseURL = "wss://capslock-party-relay.deadweb.workers.dev"

    static let `default` = PartyRoomConfig(
        roomCode: "capslock-squad",
        relayBaseURL: defaultRelayBaseURL,
        autoConnect: true
    )
}
