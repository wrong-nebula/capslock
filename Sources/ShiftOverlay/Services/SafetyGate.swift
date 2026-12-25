import Foundation

/// Deterministic SafetyGate inspired by wrong-nebula/glide.
/// Runs locally outside any model before executing OS/voice/agent actions.
struct SafetyGate: Sendable {
    private let sensitiveTokens: [String] = [
        "delete", "remove", "rm -rf", "erase", "wipe",
        "publish", "deploy", "pay", "purchase", "buy", "checkout",
        "transfer", "quit", "cmd+q", "shutdown", "reboot", "format"
    ]

    func evaluate(utterance: String, targetRole: String? = nil) -> SafetyVerdict {
        if let role = targetRole, role == "AXSecureTextField" {
            return .blocked(reason: "Blocked by SafetyGate: secure password field (AXSecureTextField)")
        }

        let lower = utterance.lowercased()
        for token in sensitiveTokens where lower.contains(token) {
            return .requireApproval(reason: "Sensitive action '\(token)' requires Allow Once confirmation")
        }

        return .allow
    }
}
