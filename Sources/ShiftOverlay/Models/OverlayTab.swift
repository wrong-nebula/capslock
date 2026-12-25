import Foundation

enum OverlayTab: String, CaseIterable, Identifiable, Sendable {
    case play
    case squad
    case command
    case studio

    var id: String { rawValue }

    var title: String {
        switch self {
        case .play: "Play"
        case .squad: "Squad"
        case .command: "Command"
        case .studio: "Studio"
        }
    }

    var systemImage: String {
        switch self {
        case .play: "play.rectangle.fill"
        case .squad: "person.2.fill"
        case .command: "command"
        case .studio: "slider.horizontal.3"
        }
    }

    var shortcutBadge: String {
        switch self {
        case .play: "⌘1"
        case .squad: "⌘2"
        case .command: "⌘3"
        case .studio: "⌘4"
        }
    }
}
