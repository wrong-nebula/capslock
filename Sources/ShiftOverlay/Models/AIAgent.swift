import Foundation

struct AIAgent: Identifiable, Sendable {
    let id: String
    var handle: String
    var name: String
    var ownerName: String
    var isExternalFriendAgent: Bool
    var vendor: AgentVendor
    var role: String
    var surface: SurfaceKind
    var protocolTag: String
    var permission: AgentPermissionScope
    var status: AgentStatus
    var progress: Double
    var currentTask: String
    var pendingActionTitle: String?
    var inParty: Bool
    var endpoint: String
}
