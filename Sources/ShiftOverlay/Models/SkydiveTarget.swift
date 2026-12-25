import CoreGraphics
import Foundation

struct SkydiveTarget: Identifiable, Sendable {
    let id: Int
    let number: Int
    let title: String
    let role: String
    let frame: CGRect
    let isSimulated: Bool
}
