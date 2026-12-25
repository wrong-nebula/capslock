import Foundation

enum AgentPermissionScope: String, CaseIterable, Identifiable, Sendable {
    case readContext
    case speakInParty
    case proposeApproval
    case actAutonomous

    var id: String { rawValue }

    var shortLabel: String {
        switch self {
        case .readContext: "READ"
        case .speakInParty: "SPEAK"
        case .proposeApproval: "PROPOSE [!]"
        case .actAutonomous: "ACT"
        }
    }

    var description: String {
        switch self {
        case .readContext: "Read-only access to active world & party state"
        case .speakInParty: "Can reply & hand off messages in Party Mesh"
        case .proposeApproval: "Mutations require 1-click Menubar approval"
        case .actAutonomous: "Can execute directly in hooked engine/world"
        }
    }

    var nextScope: AgentPermissionScope {
        switch self {
        case .readContext: .speakInParty
        case .speakInParty: .proposeApproval
        case .proposeApproval: .actAutonomous
        case .actAutonomous: .readContext
        }
    }
}
