import Foundation

enum IntegrationStatus: String, Sendable {
    case connected
    case detected
    case available

    var label: String {
        switch self {
        case .connected: "Live"
        case .detected: "Installed"
        case .available: "Connector"
        }
    }
}
