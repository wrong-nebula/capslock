import Foundation

struct VoiceCommandTrace: Identifiable, Sendable {
    let id: String
    let utterance: String
    let tier: ExecutionTier
    let latencyMs: Double
    let outcome: String
    let requiresApproval: Bool
    let timestampLabel: String
}
