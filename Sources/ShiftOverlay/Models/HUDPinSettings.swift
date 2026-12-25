import Foundation

struct HUDPinSettings: Codable, Sendable {
    static let opacityPresets: [Double] = [1.0, 0.85, 0.65]

    /// Smart Auto-HUD automatically displays only live, relevant micro-widgets
    /// (Ghost Delta while playing, Agent Progress while working, Party Voice when live).
    var autoMode: Bool = true
    var showParty: Bool = true
    var showAgentProgress: Bool = true
    var showSurfaceTelemetry: Bool = true
    var showLiveGhost: Bool = true

    /// Global fallback HUD opacity (0.65 – 1.0) and per-game/surface overrides (Steam Overlay style).
    var defaultOpacity: Double = 1.0
    var perGameOpacity: [String: Double] = [:]

    func opacity(for contextKey: String) -> Double {
        let raw = perGameOpacity[contextKey] ?? defaultOpacity
        return min(1.0, max(0.35, raw))
    }

    @discardableResult
    mutating func cycleOpacity(for contextKey: String) -> Double {
        let current = opacity(for: contextKey)
        let next: Double
        if let idx = Self.opacityPresets.firstIndex(where: { abs($0 - current) < 0.03 }) {
            next = Self.opacityPresets[(idx + 1) % Self.opacityPresets.count]
        } else {
            next = Self.opacityPresets[1]
        }
        perGameOpacity[contextKey] = next
        return next
    }
}
