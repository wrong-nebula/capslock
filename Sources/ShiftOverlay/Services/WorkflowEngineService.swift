import Foundation

/// Loads & persists composable cross-app CAPSLOCK workflows in ~/.config/capslock/workflows/*.json
struct WorkflowEngineService: Sendable {
    var workflowsDirectory: URL {
        CapslockPaths.directory("workflows")
    }

    func loadOrSeedWorkflows() -> [ShiftWorkflow] {
        let fm = FileManager.default
        try? fm.createDirectory(at: workflowsDirectory, withIntermediateDirectories: true)

        let existing = loadFromDisk()
        if !existing.isEmpty {
            return existing
        }

        let defaults = Self.defaultWorkflows()
        for wf in defaults {
            save(wf)
        }
        return defaults
    }

    func fileURL(forWorkflowID id: String) -> URL {
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_"))
        let sanitized = id
            .unicodeScalars
            .map { allowed.contains($0) ? Character($0) : "-" }
            .reduce("") { $0 + String($1) }
            .trimmingCharacters(in: CharacterSet(charactersIn: "-_"))
        let safeName = sanitized.isEmpty ? "workflow" : String(sanitized.prefix(64))
        return workflowsDirectory.appendingPathComponent("\(safeName).json")
    }

    func save(_ workflow: ShiftWorkflow) {
        let fm = FileManager.default
        try? fm.createDirectory(at: workflowsDirectory, withIntermediateDirectories: true)
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(workflow) else { return }
        let file = fileURL(forWorkflowID: workflow.id)
        try? data.write(to: file, options: [.atomic])
    }

    private func loadFromDisk() -> [ShiftWorkflow] {
        guard let files = try? FileManager.default.contentsOfDirectory(
            at: workflowsDirectory,
            includingPropertiesForKeys: nil,
            options: [.skipsHiddenFiles]
        ) else {
            return []
        }

        var items: [ShiftWorkflow] = []
        for file in files where file.pathExtension == "json" {
            if let data = try? Data(contentsOf: file),
               let wf = try? JSONDecoder().decode(ShiftWorkflow.self, from: data) {
                items.append(wf)
            }
        }
        return items.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
    }

    static func defaultWorkflows() -> [ShiftWorkflow] {
        [
            ShiftWorkflow(
                id: "co-build-ue5-spawn",
                name: "Co-Build Mode (UE5 + Spawn)",
                subtitle: "Tile viewport, switch to Unreal context, connect @maya/gpt → @you/gemini-ue relay, pin Agent HUD",
                voiceTrigger: "co-build mode",
                autoTriggerSurface: "unreal",
                autoTriggerEnabled: false,
                steps: [
                    WorkflowStep(id: "s1", kind: .setSurface, argument: "unreal", label: "Attach SHIFT context to Unreal Engine 5"),
                    WorkflowStep(id: "s2", kind: .tileWindow, argument: "left", label: "Tile active editor window left"),
                    WorkflowStep(id: "s3", kind: .toggleHUDPin, argument: "agent:on", label: "Pin live Agent Progress HUD"),
                    WorkflowStep(id: "s4", kind: .runMeshRecipe, argument: "gpt_gemini_ue", label: "Sync @maya/gpt → @you/gemini-ue Mesh relay")
                ]
            ),
            ShiftWorkflow(
                id: "squad-night",
                name: "Squad Night (Steam + Voice + Replay)",
                subtitle: "Switch to Steam, unmute Party mic, pin Voice HUD, and pull @kai/grok meta into Mesh",
                voiceTrigger: "squad night",
                autoTriggerSurface: "steam",
                autoTriggerEnabled: false,
                steps: [
                    WorkflowStep(id: "s1", kind: .setSurface, argument: "steam", label: "Attach context to Steam"),
                    WorkflowStep(id: "s2", kind: .setMicMuted, argument: "false", label: "Unmute Party microphone"),
                    WorkflowStep(id: "s3", kind: .toggleHUDPin, argument: "party:on", label: "Pin Party Voice HUD"),
                    WorkflowStep(id: "s4", kind: .runMeshRecipe, argument: "grok_claude_savi", label: "Sync @kai/grok patch intel into Party Mesh")
                ]
            ),
            ShiftWorkflow(
                id: "vr-session-osc",
                name: "VR Session (OSC Hands-Free)",
                subtitle: "Switch to VR/Spatial, broadcast OSC ready ping to VRChat :9000, and arm voice control",
                voiceTrigger: "vr mode",
                autoTriggerSurface: "vr",
                autoTriggerEnabled: false,
                steps: [
                    WorkflowStep(id: "s1", kind: .setSurface, argument: "vr", label: "Switch active context to VR / Spatial"),
                    WorkflowStep(id: "s2", kind: .sendOSC, argument: "SHIFT VR Mode active · Party & Agents connected", label: "Send UDP OSC /chatbox/input to 127.0.0.1:9000"),
                    WorkflowStep(id: "s3", kind: .toggleHUDPin, argument: "party:on", label: "Keep Party & Telemetry HUD pinned")
                ]
            ),
            ShiftWorkflow(
                id: "spawn-jam",
                name: "Spawn Jam (Instant Multiplayer Portal)",
                subtitle: "Switch to Spawn, copy instant multiplayer room link, and summon @you/savi + @you/claude",
                voiceTrigger: "spawn jam",
                autoTriggerSurface: "spawn",
                autoTriggerEnabled: false,
                steps: [
                    WorkflowStep(id: "s1", kind: .setSurface, argument: "spawn", label: "Switch context to Spawn"),
                    WorkflowStep(id: "s2", kind: .voiceCommand, argument: "relay grok to claude", label: "Chain Grok → Claude → Savi mod workflow"),
                    WorkflowStep(id: "s3", kind: .openURI, argument: "https://spawn.co", label: "Open spawn.co live world")
                ]
            )
        ]
    }
}
