import Foundation

struct ShiftCommand: Identifiable, Hashable, Sendable {
    let id: String
    var title: String
    var subtitle: String
    var category: CommandCategory
    var surface: SurfaceKind
    var badge: String
    var shortcutHint: String?
    var targetID: String
    var actionTag: String

    func hash(into hasher: inout Hasher) {
        hasher.combine(id)
    }

    static func == (lhs: ShiftCommand, rhs: ShiftCommand) -> Bool {
        lhs.id == rhs.id
    }
}
