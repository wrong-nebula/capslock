import Foundation

struct ShiftWorkflow: Identifiable, Codable, Sendable {
    var id: String
    var name: String
    var subtitle: String
    var voiceTrigger: String
    var autoTriggerSurface: String?
    var autoTriggerEnabled: Bool
    var steps: [WorkflowStep]
}
