import Foundation

struct IntegrationSpec: Identifiable, Sendable {
    let id: String
    var name: String
    var category: String
    var surface: SurfaceKind
    var protocolDescription: String
    var endpointOrScheme: String
    var status: IntegrationStatus
    var flows: [String]
    var quickActionTitle: String
    var quickActionKind: String
}
