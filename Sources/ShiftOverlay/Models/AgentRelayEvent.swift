import Foundation

struct AgentRelayEvent: Identifiable, Sendable {
    let id: String
    var fromHandle: String
    var fromVendor: AgentVendor
    var toHandle: String
    var toVendor: AgentVendor
    var targetAgentID: String
    var message: String
    var surface: SurfaceKind
    var status: RelayEventStatus
    var timestampLabel: String
    var isCrossOwner: Bool
}
