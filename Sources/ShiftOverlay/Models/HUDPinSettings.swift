import Foundation

struct HUDPinSettings: Sendable {
    /// Smart Auto-HUD automatically displays only live, relevant micro-widgets
    /// (Ghost Delta while playing, Agent Progress while working, Party Voice when live).
    var autoMode: Bool = true
    var showParty: Bool = true
    var showAgentProgress: Bool = true
    var showSurfaceTelemetry: Bool = true
    var showLiveGhost: Bool = true
}
