import Foundation

struct TunableParam: Identifiable, Codable, Equatable, Sendable {
    var id: String { key }
    var key: String
    var label: String
    var value: Double
    var minValue: Double
    var maxValue: Double
    var step: Double
    var unit: String?
}
