import Foundation

enum WebGamePlatform: String, CaseIterable, Identifiable, Codable, Sendable {
    case clay
    case spawn
    case opengame
    case astrocade
    case remix
    case meshy
    case itch
    case rosebud
    case spline
    case spatial
    case hfSpaces
    case cloud
    /// A normal website that is not one of the hosts above.
    case web
    /// The built-in demo, or a page served from this Mac.
    case local

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .clay: "Clay"
        case .spawn: "Spawn"
        case .opengame: "OpenGame"
        case .astrocade: "Astrocade"
        case .remix: "Remix"
        case .meshy: "Meshy Land"
        case .itch: "itch.io"
        case .rosebud: "Rosebud AI"
        case .spline: "Spline 3D"
        case .spatial: "Spatial.io"
        case .hfSpaces: "HF Spaces"
        case .cloud: "Cloud Play"
        case .web: "Web"
        case .local: "Local"
        }
    }

    var domain: String {
        switch self {
        case .clay: "clay.now"
        case .spawn: "spawn.co"
        case .opengame: "opengame.io"
        case .astrocade: "astrocade.com"
        case .remix: "remix.gg"
        case .meshy: "meshy.land"
        case .itch: "itch.io"
        case .rosebud: "play.rosebud.ai"
        case .spline: "spline.design"
        case .spatial: "spatial.io"
        case .hfSpaces: "huggingface.co/spaces"
        case .cloud: "xbox / gfn"
        case .web: "web"
        case .local: "127.0.0.1"
        }
    }

    var sdkAdapterLabel: String {
        switch self {
        case .clay: "window.clay + sliders"
        case .spawn: "spawn + Savi bridge"
        case .opengame: "@opengamehq/sdk"
        case .astrocade: "Astrocade MCP"
        case .remix: "@remix-gg/sdk"
        case .meshy: "ThreeRT · WebGPU 3D"
        case .itch: "itch HTML5 · Chrome App"
        case .rosebud: "Rosebud AI · Phaser/Three"
        case .spline: "Spline WebGL Runtime"
        case .spatial: "Spatial Creator Toolkit"
        case .hfSpaces: "HF Space · WebGPU/Gradio"
        case .cloud: "Cloud Stream + Gamepad"
        case .web: "Browser game"
        case .local: "capslock-live.js native"
        }
    }
}
