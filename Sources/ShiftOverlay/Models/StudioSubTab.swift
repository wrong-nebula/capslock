import Foundation

enum StudioSubTab: String, CaseIterable, Identifiable, Sendable {
    case voiceSkydive
    case publish
    case workflows
    case extensions
    case timeline

    var id: String { rawValue }

    var title: String {
        switch self {
        case .voiceSkydive: "Voice & Skydive"
        case .publish: "Publish"
        case .workflows: "Shifts"
        case .extensions: "Extensions & Bridge"
        case .timeline: "Timeline"
        }
    }

    var systemImage: String {
        switch self {
        case .voiceSkydive: "mic.fill"
        case .publish: "arrow.up.circle.fill"
        case .workflows: "bolt.horizontal.fill"
        case .extensions: "puzzlepiece.extension.fill"
        case .timeline: "clock.arrow.circlepath"
        }
    }
}
