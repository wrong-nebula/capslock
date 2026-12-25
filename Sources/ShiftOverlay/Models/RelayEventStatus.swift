import Foundation

enum RelayEventStatus: String, Sendable {
    case delivered
    case awaitingApproval
    case approved
    case denied

    var badgeText: String {
        switch self {
        case .delivered: "RELAYED"
        case .awaitingApproval: "APPROVAL [!]"
        case .approved: "APPROVED"
        case .denied: "DENIED"
        }
    }
}
