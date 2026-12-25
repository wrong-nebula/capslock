import SwiftUI

enum OverlayAppearance: String, CaseIterable, Identifiable, Sendable {
    case terminalMono
    case openMonoAmber
    case steamDeck
    case unrealSlate
    case spawnNeon
    case tokyoNight
    case openMonoPaper

    var id: String { rawValue }

    var label: String {
        switch self {
        case .terminalMono: "Terminal Mono"
        case .openMonoAmber: "OpenMono Amber"
        case .steamDeck: "Steam Deck"
        case .unrealSlate: "Unreal Slate"
        case .spawnNeon: "Spawn Violet"
        case .tokyoNight: "Tokyo Night"
        case .openMonoPaper: "OpenMono Paper"
        }
    }

    var inspiration: String {
        switch self {
        case .terminalMono: "Monochrome · Phosphor Green"
        case .openMonoAmber: "openmono.com · Amber on Black"
        case .steamDeck: "SteamOS · Valve Big Picture"
        case .unrealSlate: "Unreal Engine 5.5 Editor"
        case .spawnNeon: "spawn.co · Spatial Worlds"
        case .tokyoNight: "Neovim / VS Code IDE"
        case .openMonoPaper: "Zed Light · Archival Print"
        }
    }

    var systemImage: String {
        switch self {
        case .terminalMono: "terminal.fill"
        case .openMonoAmber: "textformat.abc"
        case .steamDeck: "gamecontroller.fill"
        case .unrealSlate: "cube.transparent"
        case .spawnNeon: "sparkles"
        case .tokyoNight: "moon.stars.fill"
        case .openMonoPaper: "sun.max.fill"
        }
    }

    var isDark: Bool {
        self != .openMonoPaper
    }

    var colorScheme: ColorScheme {
        isDark ? .dark : .light
    }

    var nextTheme: OverlayAppearance {
        let all = Self.allCases
        guard let idx = all.firstIndex(of: self) else { return .terminalMono }
        return all[(idx + 1) % all.count]
    }
}
