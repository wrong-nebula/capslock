import Foundation

struct DiscoveredMCPServer: Identifiable, Sendable {
    let id: String
    let name: String
    let sourceLabel: String
    let transport: String
    let targetSummary: String
}
