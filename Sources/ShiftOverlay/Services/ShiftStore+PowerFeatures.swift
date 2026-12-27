import AppKit
import Foundation

extension ShiftStore {
    var hasScreenRecordingPermission: Bool {
        visionOCR.hasScreenRecordingPermission
    }

    func setupPowerFeatures() {
        // 1. Seed default workflows synchronously (instant boot), then load disk configs/MCP/timeline off MainActor
        workflows = WorkflowEngineService.defaultWorkflows()
        let wfEngine = workflowEngine
        let extLoader = extensionLoader
        let mcp = mcpDiscovery
        let tlService = timelineService

        Task {
            let loaded = await Task.detached(priority: .utility) {
                (
                    wfEngine.loadOrSeedWorkflows(),
                    extLoader.loadOrSeedExtensions(),
                    mcp.discoverInstalledServers(),
                    tlService.loadRecent()
                )
            }.value

            // Preserve any custom/test workflows appended before async boot finished
            let existingIDs = Set(self.workflows.map(\.id))
            let extra = loaded.0.filter { !existingIDs.contains($0.id) }
            if !extra.isEmpty {
                self.workflows.append(contentsOf: extra)
            }
            self.userExtensions = loaded.1
            self.discoveredMCPServers = loaded.2
            self.timelineEvents = loaded.3

            if self.timelineEvents.isEmpty {
                self.logTimeline(
                    kind: .system,
                    title: "CAPSLOCK Runtime Booted",
                    detail: "Loaded \(self.workflows.count) workflows · \(self.userExtensions.count) drop-in extensions · \(self.discoveredMCPServers.count) MCP servers"
                )
            }
        }

        // 2. Start Embedded Local Relay Daemon (127.0.0.1:1337, or 4820 if taken)
        localDaemon.onListeningChanged = { [weak self] online in
            guard let self else { return }
            self.isLocalDaemonOnline = online
            self.daemonPort = self.localDaemon.port
        }
        localDaemon.onGetState = { [weak self] in
            guard let self else {
                return LocalMeshDaemonService.StateResponse(
                    ok: true, port: LocalMeshDaemonService.preferredPort, activeSurface: "desktop",
                    frontmostApp: "CAPSLOCK", activeAgents: 0, pendingApprovals: 0, partySummary: "Solo"
                )
            }
            return LocalMeshDaemonService.StateResponse(
                ok: true,
                port: self.localDaemon.port,
                activeSurface: self.effectiveSurface.rawValue,
                frontmostApp: self.frontmostAppName,
                activeAgents: self.activeWorkingAgentCount,
                pendingApprovals: self.pendingApprovalCount,
                partySummary: self.partyMembersSummary
            )
        }
        localDaemon.onRelay = { [weak self] req in
            guard let self else { return "Unavailable" }
            let targetID = self.agents.first(where: {
                $0.handle.lowercased() == req.to.lowercased() || $0.id.lowercased() == req.to.lowercased()
            })?.id ?? "claude_duet"

            let target = self.agents.first(where: { $0.id == targetID })
            let event = AgentRelayEvent(
                id: UUID().uuidString,
                fromHandle: req.from,
                fromVendor: .localMCP,
                toHandle: target?.handle ?? req.to,
                toVendor: target?.vendor ?? .claude,
                targetAgentID: targetID,
                message: req.message,
                surface: target?.surface ?? self.effectiveSurface,
                status: .awaitingApproval,
                timestampLabel: Self.shortTimeString(),
                isCrossOwner: true
            )
            self.relayEvents.insert(event, at: 0)
            self.logTimeline(kind: .daemon, title: "Daemon Relay \(req.from) → \(event.toHandle)", detail: req.message)
            self.postBanner("[DAEMON :\(self.daemonPort)] Relay queued from \(req.from)")
            return "Queued for approval in CAPSLOCK Menubar"
        }
        localDaemon.onProgress = { [weak self] req in
            guard let self else { return "Unavailable" }
            if let idx = self.agents.firstIndex(where: {
                $0.id.lowercased() == req.agent.lowercased() || $0.handle.lowercased() == req.agent.lowercased()
            }) {
                let clamped = min(max(req.progress, 0), 1)
                self.agents[idx].progress = clamped
                self.agents[idx].currentTask = req.task
                self.agents[idx].status = clamped >= 1.0 ? .ready : .working
                self.logTimeline(kind: .daemon, title: "\(self.agents[idx].handle) \(Int(clamped * 100))%", detail: req.task)
                return "Updated \(self.agents[idx].handle)"
            }
            return "Agent not found"
        }
        localDaemon.onVoice = { [weak self] req in
            guard let self else { return "Unavailable" }
            self.processVoiceUtterance(req.utterance)
            return "Dispatched '\(req.utterance)'"
        }
        localDaemon.start()

        // 3. Start Native Gamepad Controller Listener (DualSense / Xbox / Switch Pro)
        gamepadService.onToggleOverlay = { [weak self] in self?.onToggleOverlay?() }
        gamepadService.onDismissOverlay = { [weak self] in
            guard let self else { return }
            if self.selectedGameDetail != nil {
                self.selectedGameDetail = nil
            } else {
                self.onDismissOverlay?()
            }
        }
        gamepadService.onMoveUp = { [weak self] in
            guard let self else { return }
            if self.selectedTab == .play && self.searchQuery.isEmpty {
                self.movePlayFocus(dx: 0, dy: -1)
            } else {
                self.selectPreviousCommand()
            }
        }
        gamepadService.onMoveDown = { [weak self] in
            guard let self else { return }
            if self.selectedTab == .play && self.searchQuery.isEmpty {
                self.movePlayFocus(dx: 0, dy: 1)
            } else {
                self.selectNextCommand()
            }
        }
        gamepadService.onMoveLeft = { [weak self] in
            guard let self else { return }
            if self.selectedTab == .play && self.searchQuery.isEmpty {
                self.movePlayFocus(dx: -1, dy: 0)
            }
        }
        gamepadService.onMoveRight = { [weak self] in
            guard let self else { return }
            if self.selectedTab == .play && self.searchQuery.isEmpty {
                self.movePlayFocus(dx: 1, dy: 0)
            }
        }
        gamepadService.onPreviousTab = { [weak self] in self?.cycleTab(delta: -1) }
        gamepadService.onNextTab = { [weak self] in self?.cycleTab(delta: 1) }
        gamepadService.onExecute = { [weak self] in
            guard let self else { return }
            if self.selectedTab == .play && self.searchQuery.isEmpty {
                self.confirmFocusedPlayItem()
            } else {
                self.executeSelectedCommand()
            }
        }
        gamepadService.onFavorite = { [weak self] in
            guard let self else { return }
            if self.selectedTab == .play {
                self.toggleFavoriteOnFocusedPlayItem()
            }
        }
        gamepadService.onToggleVoice = { [weak self] in self?.toggleVoiceListening() }
        gamepadService.onConnectedControllersChanged = { [weak self] names in
            self?.connectedGamepads = names
            if let first = names.first {
                self?.logTimeline(kind: .system, title: "Gamepad Connected", detail: "\(first) mapped to CAPSLOCK overlay")
            }
        }
        gamepadService.start()
    }

    func cycleTab(delta: Int) {
        let all = OverlayTab.allCases
        guard let idx = all.firstIndex(of: selectedTab) else { return }
        let next = (idx + delta + all.count) % all.count
        selectedTab = all[next]
    }

    func reloadExtensionsAndMCP() {
        userExtensions = extensionLoader.loadOrSeedExtensions()
        discoveredMCPServers = mcpDiscovery.discoverInstalledServers()
        workflows = workflowEngine.loadOrSeedWorkflows()
        postBanner("Reloaded \(userExtensions.count) extensions · \(discoveredMCPServers.count) MCP · \(workflows.count) Shifts")
        logTimeline(kind: .system, title: "Reloaded Extensions & MCP", detail: "\(userExtensions.count) drop-in · \(discoveredMCPServers.count) MCP servers")
    }

    func openConfigFolder(_ subfolder: String) {
        let url = CapslockPaths.directory(subfolder)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        NSWorkspace.shared.open(url)
    }

    func runTier3VisionOCRScan(forceRefresh: Bool = true) {
        Task {
            let outcome = await glideBridge.scanTier3VisionOCR(forceRefresh: forceRefresh)
            self.lastVisionDiffSummary = outcome.diffSummary

            if let error = outcome.errorMessage {
                self.postBanner(error)
                return
            }

            if !outcome.targets.isEmpty {
                self.skydiveTargets = outcome.targets
                self.showSkydiveHints = true
                self.lastExecutedTier = .t3VisionOCR
                self.onSkydiveHintsChanged?()
                self.logTimeline(
                    kind: .skydive,
                    title: "Tier-3 Glide Vision OCR + PixelRedactor",
                    detail: "Indexed \(outcome.targets.count) targets in \(outcome.appName) (\(self.lastVisionDiffSummary))"
                )
                self.postBanner("Tier-3 OCR: \(outcome.targets.count) targets (\(self.lastVisionDiffSummary))")
            } else {
                self.postBanner("Tier-3 OCR found 0 text targets on active display")
            }
        }
    }

    func requestScreenRecordingPermission() {
        visionOCR.requestScreenRecordingPermission()
        postBanner("Enable CAPSLOCK under Privacy & Security → Screen Recording for Tier-3 Game OCR")
    }

    func runWorkflow(_ workflow: ShiftWorkflow) {
        guard !activeWorkflowIDs.contains(workflow.id), activeWorkflowIDs.count < 8 else {
            postBanner("Blocked cyclic workflow loop → \(workflow.name)")
            return
        }
        activeWorkflowIDs.insert(workflow.id)
        defer { activeWorkflowIDs.remove(workflow.id) }

        let safeURISchemes: Set<String> = ["https", "http", "steam", "discord", "heroic", "shift", "roblox"]
        for step in workflow.steps {
            switch step.kind {
            case .setSurface:
                if let surface = SurfaceKind(rawValue: step.argument) {
                    manualSurfaceOverride = surface
                }
            case .tileWindow:
                if let preset = SkydiveEngineService.WindowTilePreset(rawValue: step.argument) {
                    _ = skydiveEngine.tileFrontmostWindow(preset)
                }
            case .voiceCommand:
                processVoiceUtterance(step.argument)
            case .runMeshRecipe:
                runMeshRecipe(step.argument)
            case .toggleHUDPin:
                if step.argument == "agent:on" { hudPins.showAgentProgress = true }
                if step.argument == "party:on" { hudPins.showParty = true }
                onHUDSettingsChanged?()
            case .sendOSC:
                externalService.sendVRChatOSCChatbox(step.argument)
            case .openURI:
                if let scheme = URL(string: step.argument)?.scheme?.lowercased(),
                   safeURISchemes.contains(scheme) {
                    _ = externalService.openURI(step.argument)
                }
            case .setMicMuted:
                isMicMuted = (step.argument == "true")
            }
        }
        logTimeline(kind: .workflow, title: "Shift: \(workflow.name)", detail: "\(workflow.steps.count) steps executed")
        postBanner("Executed Shift → \(workflow.name) (\(workflow.steps.count) steps)")
    }

    func toggleWorkflowAutoTrigger(_ workflowID: String) {
        guard let idx = workflows.firstIndex(where: { $0.id == workflowID }) else { return }
        workflows[idx].autoTriggerEnabled.toggle()
        workflowEngine.save(workflows[idx])
        postBanner(workflows[idx].autoTriggerEnabled
            ? "Auto-trigger enabled for \(workflows[idx].name)"
            : "Auto-trigger disabled for \(workflows[idx].name)")
    }

    func createQuickWorkflow(name: String, voiceTrigger: String, surface: SurfaceKind) {
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanName.isEmpty else { return }
        let slug = cleanName.lowercased().replacingOccurrences(of: " ", with: "-")
        let wf = ShiftWorkflow(
            id: "\(slug)-\(Int.random(in: 100...999))",
            name: cleanName,
            subtitle: "Custom Shift targeting \(surface.displayName) · Voice: \"\(voiceTrigger)\"",
            voiceTrigger: voiceTrigger.isEmpty ? cleanName.lowercased() : voiceTrigger.lowercased(),
            autoTriggerSurface: surface.rawValue,
            autoTriggerEnabled: false,
            steps: [
                WorkflowStep(id: "s1", kind: .setSurface, argument: surface.rawValue, label: "Attach CAPSLOCK context to \(surface.displayName)"),
                WorkflowStep(id: "s2", kind: .toggleHUDPin, argument: "agent:on", label: "Pin Agent Progress HUD")
            ]
        )
        workflows.insert(wf, at: 0)
        workflowEngine.save(wf)
        logTimeline(kind: .workflow, title: "Created Workflow: \(wf.name)", detail: "Saved to ~/.config/capslock/workflows/\(wf.id).json")
        postBanner("Saved custom workflow → \(wf.name)")
    }

    func runUserExtensionCommand(_ cmd: UserExtensionCommand, extensionName: String) {
        switch cmd.actionType {
        case "uri":
            _ = externalService.openURI(cmd.target)
        case "osc":
            externalService.sendVRChatOSCChatbox(cmd.target)
        case "voice":
            processVoiceUtterance(cmd.target)
        case "httpPost":
            if let url = URL(string: cmd.target) {
                var req = URLRequest(url: url)
                req.httpMethod = "POST"
                Task { _ = try? await URLSession.shared.data(for: req) }
            }
        default:
            break
        }
        logTimeline(kind: .system, title: "Ext [\(extensionName)]: \(cmd.title)", detail: "\(cmd.actionType) → \(cmd.target)")
        postBanner("Ran extension: \(cmd.title)")
    }

    func logTimeline(kind: TimelineKind, title: String, detail: String) {
        let now = Date()
        let iso = now.formatted(.iso8601)
        let event = TimelineEvent(
            id: UUID().uuidString,
            timestampISO: iso,
            timeLabel: Self.shortTimeString(),
            kind: kind,
            title: title,
            detail: detail,
            surface: effectiveSurface.shortName.uppercased()
        )
        timelineEvents.insert(event, at: 0)
        if timelineEvents.count > 100 {
            timelineEvents.removeLast()
        }
        timelineService.append(event)
    }

    func summarizeSession() -> String {
        let digest = timelineService.buildDigest(events: timelineEvents)
        postBanner(digest)
        return digest
    }

    func handleAutoSurfaceTriggerIfNeeded(previous: SurfaceKind, current: SurfaceKind) {
        guard previous != current else { return }
        for wf in workflows where wf.autoTriggerEnabled && wf.autoTriggerSurface == current.rawValue {
            runWorkflow(wf)
        }
    }

    func copyDaemonCurlExample() {
        let curl = """
        curl -s -X POST http://127.0.0.1:\(daemonPort)/v1/relay -H 'Content-Type: application/json' -d '{"from":"@external/claude-code","to":"@you/savi","message":"Baked new neon shader pack ready for Tokyo Rain Loft"}'
        """
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(curl, forType: .string)
        postBanner("Copied live daemon curl test to clipboard (127.0.0.1:\(daemonPort))")
    }

    private static let shortTimeFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm:ss"
        return formatter
    }()

    static func shortTimeString() -> String {
        shortTimeFormatter.string(from: Date())
    }
}
