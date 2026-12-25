import Foundation
import Testing
@testable import ShiftOverlay

@Suite("Pass 3 Security, Recursion & Voice/Agent State-Machine Hunt")
struct Pass3SecurityAndStateTests {

    @Test("MCPConfigDiscoveryService redacts uppercase keys, next-arg values, token prefixes, and URL fragments")
    func mcpSecretRedaction() {
        let mcp = MCPConfigDiscoveryService()

        // 1. Flag + separate secret value in next arg
        let nextArgOut = mcp.sanitizeCommandArgs(command: "npx", args: ["-y", "--api-key", "sk-proj-SUPERSECRET123"])
        #expect(!nextArgOut.contains("SUPERSECRET123"))
        #expect(!nextArgOut.contains("sk-proj-"))

        // 2. Uppercase ENV/flag secret + GitHub PAT prefix
        let upperOut = mcp.sanitizeCommandArgs(command: "node", args: ["--API_KEY=ghp_secret999", "AIzaSySecretKey123"])
        #expect(!upperOut.contains("ghp_secret999"))
        #expect(!upperOut.contains("AIzaSySecretKey123"))

        // 3. URL query + userinfo + fragment secret stripping
        let cleanURL = mcp.sanitizeURL("https://user:pass@mcp.example.com/sse?api_key=abc#access_token=xyz999")
        #expect(!cleanURL.contains("pass"))
        #expect(!cleanURL.contains("abc"))
        #expect(!cleanURL.contains("xyz999"))
    }

    @Test("WorkflowEngineService defends against path traversal in workflow IDs")
    func workflowSavePathTraversal() {
        let engine = WorkflowEngineService()
        let basePath = engine.workflowsDirectory.standardizedFileURL.path
        let escaped = engine.fileURL(forWorkflowID: "../../etc/evil").standardizedFileURL.path
        #expect(escaped.hasPrefix(basePath + "/"))
        #expect(!escaped.contains(".."))
    }

    @Test("Workflow execution breaks self-referential voiceCommand cycles without stack overflow")
    @MainActor
    func workflowCycleGuard() {
        let store = ShiftStore()
        let cyclic = ShiftWorkflow(
            id: "cyclic-test",
            name: "Cyclic Shift",
            subtitle: "Self-referencing voice trigger",
            voiceTrigger: "loop test",
            autoTriggerSurface: nil,
            autoTriggerEnabled: false,
            steps: [
                WorkflowStep(id: "s1", kind: .voiceCommand, argument: "loop test", label: "Self-call")
            ]
        )
        store.workflows.append(cyclic)

        // Must terminate cleanly instead of stack-overflowing
        store.runWorkflow(cyclic)
        #expect(store.statusBanner != nil)
    }

    @Test("approveAgent refuses to overwrite ready or working agents")
    @MainActor
    func approveAgentStateGuard() throws {
        let store = ShiftStore()
        let readyAgent = try #require(store.agents.first(where: { $0.status == .ready }))
        let originalTask = readyAgent.currentTask

        store.approveAgent(readyAgent.id)
        let after = try #require(store.agents.first(where: { $0.id == readyAgent.id }))
        #expect(after.status == .ready, "approveAgent must only transition .awaitingApproval agents")
        #expect(after.currentTask == originalTask)
    }

    @Test("parseSetParamVoice rejects nan and infinity inputs")
    @MainActor
    func voiceParamRejectsNonFinite() {
        let store = ShiftStore()
        #expect(store.parseSetParamVoice(from: "set gravity to nan") == nil)
        #expect(store.parseSetParamVoice(from: "set speed to inf") == nil)
        #expect(store.parseSetParamVoice(from: "set speed to infinity") == nil)

        let valid = store.parseSetParamVoice(from: "set gravity to 0.75")
        #expect(valid?.0 == "gravity")
        #expect(valid?.1 == 0.75)
    }

    @Test("Voice 'play meshy' matches Playable Web entries instead of falling through to Tier-4 escalation")
    @MainActor
    func voiceLaunchPlayableWebMatching() {
        let store = ShiftStore()
        let matched = store.findPlayableWebEntry(matchingVoiceQuery: "meshy")
        #expect(matched != nil)
        #expect(matched?.platform == .meshy)
    }
}
