import AppKit
import Foundation

/// Builds standardized A2A (Agent-to-Agent) / MCP relay envelopes so cross-vendor agents
/// (Claude, ChatGPT, Grok, Gemini, Savi, Muse, Local MCP) can exchange scoped handoffs.
struct AgentMeshRelayService: Sendable {
    struct A2AEnvelope: Codable, Sendable {
        let schema: String
        let id: String
        let timestamp: String
        let fromHandle: String
        let fromVendor: String
        let toHandle: String
        let toVendor: String
        let surface: String
        let permissionScope: String
        let requiresHumanApproval: Bool
        let payload: String
    }

    func makeEnvelope(
        from: AIAgent,
        to: AIAgent,
        message: String,
        surface: SurfaceKind,
        requiresApproval: Bool
    ) -> A2AEnvelope {
        let formatter = ISO8601DateFormatter()
        return A2AEnvelope(
            schema: "shift.mesh.a2a/v1",
            id: UUID().uuidString,
            timestamp: formatter.string(from: Date()),
            fromHandle: from.handle,
            fromVendor: from.vendor.shortTag,
            toHandle: to.handle,
            toVendor: to.vendor.shortTag,
            surface: surface.rawValue,
            permissionScope: to.permission.rawValue,
            requiresHumanApproval: requiresApproval,
            payload: message
        )
    }

    @MainActor
    func copyEnvelopeJSON(_ envelope: A2AEnvelope) -> Bool {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(envelope),
              let json = String(data: data, encoding: .utf8) else {
            return false
        }
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(json, forType: .string)
        return true
    }

    /// Optional local relay webhook dispatch if a local A2A bridge is listening on this Mac
    func postToLocalBridgeIfRunning(_ envelope: A2AEnvelope, port: UInt16) async {
        guard let url = URL(string: "http://127.0.0.1:\(port)/v1/relay"),
              let body = try? JSONEncoder().encode(envelope) else {
            return
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 0.5
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = body
        _ = try? await URLSession.shared.data(for: request)
    }
}
