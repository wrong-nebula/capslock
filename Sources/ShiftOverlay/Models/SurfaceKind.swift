import SwiftUI

enum SurfaceKind: String, CaseIterable, Identifiable, Codable, Sendable {
    case unreal
    case steam
    case spawn
    case vr
    case unity
    case godot
    case blender
    case discord
    case obs
    case desktop

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .unreal: "Unreal Engine"
        case .steam: "Steam"
        case .spawn: "Spawn"
        case .vr: "VR / Spatial"
        case .unity: "Unity"
        case .godot: "Godot"
        case .blender: "Blender"
        case .discord: "Discord"
        case .obs: "OBS Studio"
        case .desktop: "Desktop"
        }
    }

    var shortName: String {
        switch self {
        case .unreal: "UE5"
        case .steam: "Steam"
        case .spawn: "Spawn"
        case .vr: "VR"
        case .unity: "Unity"
        case .godot: "Godot"
        case .blender: "Blender"
        case .discord: "Discord"
        case .obs: "OBS"
        case .desktop: "Desktop"
        }
    }

    var systemImage: String {
        switch self {
        case .unreal: "cube.transparent"
        case .steam: "gamecontroller.fill"
        case .spawn: "sparkles"
        case .vr: "visionpro.fill"
        case .unity: "arkit"
        case .godot: "cpu"
        case .blender: "rotate.3d"
        case .discord: "waveform.circle.fill"
        case .obs: "record.circle"
        case .desktop: "macwindow"
        }
    }

    var accentColor: Color {
        switch self {
        case .unreal: .blue
        case .steam: .orange
        case .spawn: .purple
        case .vr: .cyan
        case .unity: .indigo
        case .godot: .teal
        case .blender: .yellow
        case .discord: .mint
        case .obs: .red
        case .desktop: .green
        }
    }
}
