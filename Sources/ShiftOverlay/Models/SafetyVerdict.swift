import Foundation

enum SafetyVerdict: Sendable {
    case allow
    case requireApproval(reason: String)
    case blocked(reason: String)
}
