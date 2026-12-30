import Foundation

enum StudioSubTab: String, CaseIterable, Identifiable, Sendable {
    case voiceSkydive
    case workflows
    case extensions
    case timeline

    var id: String { rawValue }

    var title: String {
        switch self {
        case .voiceSkydive: "Voice"
        case .workflows: "Shifts"
        case .extensions: "Connections"
        case .timeline: "History"
        }
    }
}
