import Foundation

/// Glide / Skydive inspired 6-tier local-first execution ladder.
enum ExecutionTier: String, CaseIterable, Identifiable, Sendable {
    case t0Grammar = "T0"
    case t1Accessibility = "T1"
    case t2SemanticBridge = "T2"
    case t3VisionOCR = "T3"
    case t4AgentDelta = "T4"
    case t5VisualROI = "T5"

    var id: String { rawValue }

    var title: String {
        switch self {
        case .t0Grammar: "Deterministic Grammar"
        case .t1Accessibility: "AX Live Tree & Press"
        case .t2SemanticBridge: "OS & Engine Bridge"
        case .t3VisionOCR: "ScreenCapture + Vision OCR"
        case .t4AgentDelta: "Delta Escalation → Mesh AI"
        case .t5VisualROI: "Tile-Diff ROI Crop"
        }
    }

    var tokenCost: String {
        switch self {
        case .t0Grammar, .t1Accessibility, .t2SemanticBridge, .t3VisionOCR: "0 tokens"
        case .t4AgentDelta: "~200 tok · 0 px"
        case .t5VisualROI: "ROI crop"
        }
    }
}
