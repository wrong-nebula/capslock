import Foundation

enum TimelineKind: String, Codable, Sendable {
    case voice
    case mesh
    case workflow
    case skydive
    case liveOps
    case daemon
    case system

    var tag: String {
        switch self {
        case .liveOps: "LIVE-OPS"
        default: rawValue.uppercased()
        }
    }
}

struct TimelineEvent: Identifiable, Codable, Sendable {
    let id: String
    let timestampISO: String
    let timeLabel: String
    let kind: TimelineKind
    let title: String
    let detail: String
    let surface: String
}
