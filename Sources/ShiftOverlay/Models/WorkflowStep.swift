import Foundation

enum WorkflowStepKind: String, Codable, Sendable {
    case setSurface
    case tileWindow
    case voiceCommand
    case runMeshRecipe
    case toggleHUDPin
    case sendOSC
    case openURI
    case setMicMuted
}

struct WorkflowStep: Identifiable, Codable, Sendable {
    var id: String
    var kind: WorkflowStepKind
    var argument: String
    var label: String
}
