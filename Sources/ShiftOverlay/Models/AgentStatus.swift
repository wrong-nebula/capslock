import Foundation

enum AgentStatus: String, Sendable {
    case working
    case awaitingApproval
    case ready
    case inWorld

    var label: String {
        switch self {
        case .working: "Working"
        case .awaitingApproval: "Needs Approval"
        case .ready: "Ready"
        case .inWorld: "In World"
        }
    }
}
