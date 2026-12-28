import AppKit
import Foundation

extension ShiftStore {
    var voiceAuthSummary: String {
        voiceService.authorizationSummary
    }

    var isAccessibilityTrusted: Bool {
        skydiveEngine.isAccessibilityTrusted
    }

    var skydiveTargetAppName: String {
        skydiveEngine.lastScannedAppName
    }

    func setupVoiceAndSkydive() {
        // Wire GlideCore VoiceEngine (FluidAudio Parakeet Ultra ANE + AEC/VAD/SmartTurn/VoiceID)
        glideBridge.onPartialTranscript = { [weak self] partial in
            self?.liveTranscript = partial
        }
        glideBridge.onFinalTranscript = { [weak self] finalText in
            self?.liveTranscript = finalText
            self?.processVoiceUtterance(finalText)
        }
        glideBridge.onAudioLevel = { [weak self] level in
            self?.voiceAudioLevel = level
        }
        glideBridge.onVoiceStateChanged = { [weak self] listening, errorMessage in
            self?.isVoiceListening = listening
            if let errorMessage {
                self?.postBanner(errorMessage)
            }
        }
        glideBridge.onSpeakerRejected = { [weak self] score in
            self?.postBanner(String(format: "Voice ID rejected non-owner audio (score %.2f)", score))
        }
        glideBridge.onWatcherStatusChanged = { [weak self] summary in
            self?.activeWatcherSummary = summary
        }
        glideBridge.onWatcherAlert = { [weak self] alert in
            self?.postBanner("[WATCHER] \(alert)")
            self?.logTimeline(kind: .skydive, title: "Screen Watcher Fired", detail: alert)
        }
        glideBridge.onWatcherTriggeredCommand = { [weak self] followUp in
            // Always route watcher follow-up actions back through SafetyGate!
            self?.processVoiceUtterance(followUp)
        }

        // Keep legacy Apple VoiceControlService callbacks wired as a fallback
        voiceService.onPartialTranscript = { [weak self] partial in
            self?.liveTranscript = partial
        }
        voiceService.onFinalTranscript = { [weak self] finalText in
            self?.liveTranscript = finalText
            self?.processVoiceUtterance(finalText)
        }
        voiceService.onAudioLevel = { [weak self] level in
            self?.voiceAudioLevel = level
        }
        voiceService.onStateChanged = { [weak self] listening, errorMessage in
            self?.isVoiceListening = listening
            if let errorMessage {
                self?.postBanner(errorMessage)
            }
        }

        // Detect standalone Glide.app for conflict-free coexistence & warm custom vocabulary
        glideBridge.refreshCoexistence()
        refreshGlideCustomVocabulary()
        syncGlideUIState()

        if let fast = glideBridge.scanAXTargetsFast(), !fast.targets.isEmpty {
            skydiveTargets = fast.targets
        } else {
            skydiveTargets = skydiveEngine.scanActiveWindowTargets()
        }
        voiceTraces = [
            VoiceCommandTrace(
                id: "seed-trace-1",
                utterance: "show numbers",
                tier: .t1Accessibility,
                latencyMs: 5.2,
                outcome: "AXLiveCache indexed \(skydiveTargets.count) clickable targets (0 tokens)",
                requiresApproval: false,
                timestampLabel: "19:29"
            ),
            VoiceCommandTrace(
                id: "seed-trace-2",
                utterance: "relay grok to claude",
                tier: .t0Grammar,
                latencyMs: 0.6,
                outcome: "Triggered cross-vendor Mesh recipe (@kai/grok → @you/claude → @you/savi)",
                requiresApproval: false,
                timestampLabel: "19:28"
            )
        ]
    }

    func syncGlideUIState() {
        glideCoexistenceMode = glideBridge.coexistenceMode
        glideStatusSummary = glideBridge.statusSummary
        activeWatcherSummary = glideBridge.activeWatcherSummary
        glideVoiceUpgrades = glideBridge.upgradeStatus
        sttEngineLabel = glideBridge.sttSummaryLabel
    }

    /// Boosts FluidAudio Parakeet Ultra decode-time vocabulary with all CAPSLOCK games, worlds, friends & agents.
    func refreshGlideCustomVocabulary() {
        var terms: [String] = ["CAPSLOCK", "Spawn", "Swingverse", "Meshy Land", "Unreal", "Steam", "Skydive", "Live Ops"]
        terms.append(contentsOf: experiences.map(\.title))
        terms.append(contentsOf: playableWebEntries.map(\.title))
        terms.append(contentsOf: friends.map(\.name))
        terms.append(contentsOf: agents.map(\.name))
        terms.append(contentsOf: agents.map(\.handle))
        glideBridge.updateCustomVocabulary(terms)
        syncGlideUIState()
    }

    func warmParakeetUltraSTT() {
        refreshGlideCustomVocabulary()
        glideBridge.warmParakeetUltraModel { [weak self] msg in
            self?.postBanner(msg)
            self?.syncGlideUIState()
        }
    }

    func toggleGlideVoiceUpgrade(_ upgrade: GlideVoiceUpgrade) {
        let isCurrentlyEnabled: Bool
        let isInstalled: Bool
        switch upgrade {
        case .neuralAEC:
            isCurrentlyEnabled = glideVoiceUpgrades.neuralAECEnabled
            isInstalled = glideVoiceUpgrades.neuralAECInstalled
        case .sileroVAD:
            isCurrentlyEnabled = glideVoiceUpgrades.sileroVADEnabled
            isInstalled = glideVoiceUpgrades.sileroVADInstalled
        case .smartTurn:
            isCurrentlyEnabled = glideVoiceUpgrades.smartTurnEnabled
            isInstalled = glideVoiceUpgrades.smartTurnInstalled
        case .voiceID:
            isCurrentlyEnabled = glideVoiceUpgrades.voiceIDEnabled
            isInstalled = glideVoiceUpgrades.voiceIDInstalled
        }

        if isCurrentlyEnabled {
            glideBridge.setVoiceUpgrade(upgrade, enabled: false)
            postBanner("Disabled \(upgrade.label)")
            Task {
                try? await Task.sleep(for: .milliseconds(80))
                self.syncGlideUIState()
            }
        } else if isInstalled {
            glideBridge.setVoiceUpgrade(upgrade, enabled: true)
            postBanner("Enabled \(upgrade.label) (local CoreML)")
            Task {
                try? await Task.sleep(for: .milliseconds(80))
                self.syncGlideUIState()
            }
        } else {
            glideBridge.setupVoiceUpgrade(upgrade) { [weak self] msg in
                self?.postBanner(msg)
                self?.syncGlideUIState()
            }
        }
    }

    func cancelActiveScreenWatchers() {
        let msg = glideBridge.cancelWatchers()
        activeWatcherSummary = glideBridge.activeWatcherSummary
        postBanner(msg)
    }

    func triggerMultiStepRewind() {
        let start = CFAbsoluteTimeGetCurrent()
        Task {
            let msg = await glideBridge.rewindLastTask()
            self.canUndoLastTask = await glideBridge.canUndoLastTask()
            self.postBanner(msg)
            self.finishTrace("undo all of that", tier: .t0Grammar, start: start, outcome: msg)
        }
    }

    func approvePendingGlideActionOnce() {
        guard let pending = pendingGlideDSLCommand else { return }
        pendingGlideDSLCommand = nil
        let start = CFAbsoluteTimeGetCurrent()
        Task {
            let res = await glideBridge.approvePendingGlideCommand(pending.dsl)
            self.postBanner(res.message)
            self.finishTrace(pending.dsl, tier: .t4AgentDelta, start: start, outcome: res.message)
        }
    }

    func denyPendingGlideAction() {
        guard let pending = pendingGlideDSLCommand else { return }
        pendingGlideDSLCommand = nil
        recordVoiceTrace(
            utterance: pending.dsl,
            tier: .t4AgentDelta,
            latencyMs: 0.2,
            outcome: "Denied Glide action by user",
            requiresApproval: true
        )
        postBanner("Denied Glide action")
    }

    func toggleVoiceListening() {
        refreshGlideCustomVocabulary()
        glideBridge.toggleVoicePTT()
    }

    func emergencyStop() {
        glideBridge.emergencyStopAll()
        voiceService.cancelListening()
        liveTranscript = ""
        showSkydiveHints = false
        pendingSafetyUtterance = nil
        pendingGlideDSLCommand = nil
        activeWatcherSummary = nil
        onSkydiveHintsChanged?()
        postBanner("EMERGENCY STOP · Voice, Watchers, Skydive & pending gates halted")
    }

    func requestAccessibilityPermission() {
        skydiveEngine.requestAccessibilityPrompt()
        skydiveEngine.openAccessibilitySettings()
        postBanner("Enable CAPSLOCK under Privacy & Security → Accessibility for live AXLiveCache")
    }

    func toggleSkydiveHints() {
        showSkydiveHints.toggle()
        if showSkydiveHints {
            if let fast = glideBridge.scanAXTargetsFast(), !fast.targets.isEmpty {
                skydiveTargets = fast.targets
            } else {
                skydiveTargets = skydiveEngine.scanActiveWindowTargets()
            }
        }
        onSkydiveHintsChanged?()
        postBanner(showSkydiveHints
            ? "Skydive Numbers active (#1–#\(skydiveTargets.count)) · say \"click <n>\""
            : "Skydive Numbers hidden")
    }

    func scanSkydiveTargets(showOverlay: Bool) {
        let appName: String
        if let fast = glideBridge.scanAXTargetsFast(), !fast.targets.isEmpty {
            skydiveTargets = fast.targets
            appName = fast.appName
        } else {
            skydiveTargets = skydiveEngine.scanActiveWindowTargets()
            appName = skydiveEngine.lastScannedAppName
        }
        showSkydiveHints = showOverlay
        onSkydiveHintsChanged?()
        postBanner("AXLiveCache indexed \(skydiveTargets.count) targets in \(appName)")
    }

    func allowPendingSafetyActionOnce() {
        guard let pending = pendingSafetyUtterance else { return }
        pendingSafetyUtterance = nil
        processVoiceUtterance(pending.utterance, bypassSafetyGate: true)
    }

    func denyPendingSafetyAction() {
        guard let pending = pendingSafetyUtterance else { return }
        pendingSafetyUtterance = nil
        recordVoiceTrace(
            utterance: pending.utterance,
            tier: .t0Grammar,
            latencyMs: 0.2,
            outcome: "Denied by user at SafetyGate",
            requiresApproval: true
        )
        postBanner("Denied \"\(pending.utterance)\"")
    }

    /// 6-tier local-first voice & text command router (T0 Grammar → T1 AX → T2 OS Bridge → T4 Mesh AI)
    func processVoiceUtterance(_ rawUtterance: String, bypassSafetyGate: Bool = false) {
        let start = CFAbsoluteTimeGetCurrent()
        let cleaned = rawUtterance.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty else { return }
        let lower = cleaned.lowercased()

        // 0. Deterministic SafetyGate (outside any LLM)
        if !bypassSafetyGate {
            switch safetyGate.evaluate(utterance: cleaned) {
            case .allow:
                break
            case .blocked(let reason):
                let ms = (CFAbsoluteTimeGetCurrent() - start) * 1000
                recordVoiceTrace(utterance: cleaned, tier: .t0Grammar, latencyMs: ms, outcome: reason, requiresApproval: true)
                postBanner(reason)
                return
            case .requireApproval(let reason):
                pendingSafetyUtterance = (cleaned, reason)
                let ms = (CFAbsoluteTimeGetCurrent() - start) * 1000
                recordVoiceTrace(utterance: cleaned, tier: .t0Grammar, latencyMs: ms, outcome: "Paused at SafetyGate: \(reason)", requiresApproval: true)
                postBanner("[SAFETY GATE] Allow Once to run \"\(cleaned)\"")
                return
            }
        }

        // Repeat last utterance ("again" / "repeat")
        if lower == "again" || lower == "repeat" {
            if let last = lastUtterance, last.lowercased() != "again", last.lowercased() != "repeat" {
                processVoiceUtterance(last, bypassSafetyGate: bypassSafetyGate)
            } else {
                postBanner("No previous command to repeat")
            }
            return
        }
        lastUtterance = cleaned

        // --- TIER 0: Glide Multi-Step Rewind (`ActionJournal`) & Zero-Token Watchers (`LocalWatcherManager`) ---
        if GlideBridgeService.isRewindCommand(cleaned) {
            triggerMultiStepRewind()
            return
        }
        if GlideBridgeService.isCancelWatchersCommand(cleaned) {
            let msg = glideBridge.cancelWatchers()
            activeWatcherSummary = glideBridge.activeWatcherSummary
            postBanner(msg)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: msg)
            return
        }
        if let watchSpec = GlideBridgeService.parseWatchCommand(cleaned) {
            let msg = glideBridge.startWatcher(rawCommand: cleaned, spec: watchSpec)
            activeWatcherSummary = glideBridge.activeWatcherSummary
            postBanner(msg)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: msg)
            return
        }

        // --- TIER 0: Deterministic Local Grammar (~0.1–3 ms, 0 tokens) ---
        if lower.contains("what should i play") || lower.contains("recommend") || lower == "for you" {
            if lower.contains("quick") || lower.contains("5") || lower.contains("five") {
                setRecommendationMood(.quickFiveMin)
            } else if lower.contains("co-op") || lower.contains("coop") || lower.contains("friends") || lower.contains("squad") {
                setRecommendationMood(.squadCoop)
            } else if lower.contains("build") || lower.contains("creative") || lower.contains("remix") {
                setRecommendationMood(.creativeBuild)
            } else if lower.contains("chill") || lower.contains("vr") {
                setRecommendationMood(.chillSpatial)
            } else if lower.contains("skill") || lower.contains("hard") {
                setRecommendationMood(.highSkill)
            } else {
                recomputeRecommendations()
            }
            selectedTab = .play
            let top = recommendedWorlds.first
            let msg = top.map { "#1 Pick: \($0.title) (\($0.matchPercent)% match — \($0.primaryReason))" } ?? "Opened Worlds recommendations"
            postBanner(msg)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: msg)
            return
        }
        if lower == "open live ops" || lower == "live ops" || lower == "live tuning" {
            selectedTab = .play
            showLiveOpsDrawer = true
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Opened Live-Ops Tuning Drawer")
            return
        }
        // Voice T0 Music Controls (Spotify / Apple Music) & OBS Replay
        if lower == "pause music" || lower == "play music" || lower == "resume music" || lower == "toggle music" {
            toggleMusicPlayPause()
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Toggled \(nowPlayingTrack?.appName ?? "Music") playback")
            return
        }
        if lower == "next track" || lower == "next song" || lower == "skip track" || lower == "skip song" {
            nextMusicTrack()
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Skipped to next track")
            return
        }
        if lower == "previous track" || lower == "previous song" || lower == "last song" {
            previousMusicTrack()
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Returned to previous track")
            return
        }
        if lower == "save replay" || lower == "clip that" || lower == "save clip" {
            triggerOBSReplaySave()
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Sent SaveReplayBuffer to OBS WebSocket v5 :4455")
            return
        }

        // Voice T0 Live Parameter Tuning: "set gravity to 0.6" / "set speed to 1.4"
        if let (paramKey, paramVal) = parseSetParamVoice(from: lower) {
            updateLiveParam(key: paramKey, value: paramVal, source: "Voice T0")
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Live-tuned \(paramKey) → \(String(format: "%.2f", paramVal)) (pushed to :\(daemonPort))")
            return
        }
        // Voice T0 Async Ghost Challenge: "challenge maya"
        if lower.hasPrefix("challenge ") {
            let friendQuery = String(cleaned.dropFirst("challenge ".count)).trimmingCharacters(in: .whitespaces)
            sendGhostChallenge(toFriendID: friendQuery)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Dispatched async ghost challenge to \(friendQuery)")
            return
        }
        if lower.contains("summarize session") || lower.contains("what happened") || lower == "timeline" {
            let digest = summarizeSession()
            selectedTab = .studio
            selectedStudioSubTab = .timeline
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: digest)
            return
        }
        if lower.contains("ocr") || lower.contains("scan game") || lower.contains("scan screen") || lower.contains("vision") {
            runTier3VisionOCRScan(forceRefresh: true)
            finishTrace(cleaned, tier: .t3VisionOCR, start: start, outcome: "Triggered Tier-3 ScreenCaptureKit + Apple Vision OCR scan")
            return
        }
        // Match any saved Workflow voice trigger
        if let matchedWF = workflows.first(where: { !$0.voiceTrigger.isEmpty && lower.contains($0.voiceTrigger.lowercased()) }) {
            runWorkflow(matchedWF)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Executed Shift workflow: \(matchedWF.name)")
            return
        }
        // Match any drop-in User Extension voice phrase
        for ext in userExtensions {
            if let matchedCmd = ext.commands.first(where: {
                if let phrase = $0.voicePhrase?.lowercased(), !phrase.isEmpty {
                    return lower.contains(phrase)
                }
                return false
            }) {
                runUserExtensionCommand(matchedCmd, extensionName: ext.name)
                finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Executed extension [\(ext.name)]: \(matchedCmd.title)")
                return
            }
        }
        if lower.contains("show numbers") || lower.contains("screen numbers") || lower == "skydive" {
            scanSkydiveTargets(showOverlay: true)
            finishTrace(cleaned, tier: .t1Accessibility, start: start, outcome: "Displayed #1–#\(skydiveTargets.count) Skydive hints over \(skydiveTargetAppName)")
            return
        }
        if lower.contains("hide numbers") || lower.contains("clear numbers") {
            showSkydiveHints = false
            onSkydiveHintsChanged?()
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Hid Skydive screen numbers")
            return
        }
        if lower == "open mesh" || lower == "show mesh" || lower == "mesh" || lower == "show friends" || lower == "open friends" || lower == "show agents" || lower == "open agents" || lower == "squad" {
            selectedTab = .squad
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched overlay to Squad (Friends · Agents · Mesh)")
            return
        }
        if lower == "show worlds" || lower == "open worlds" || lower == "show games" || lower == "play" {
            selectedTab = .play
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched overlay to Play Launcher")
            return
        }
        if lower == "studio" || lower == "open studio" {
            selectedTab = .studio
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched overlay to Studio")
            return
        }
        if lower == "mute" || lower == "mute mic" {
            if !isMicMuted { toggleMic() }
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Muted Party microphone")
            return
        }
        if lower == "unmute" || lower == "unmute mic" {
            if isMicMuted { toggleMic() }
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Unmuted Party microphone")
            return
        }
        if lower.contains("openmono") || lower.contains("amber") {
            setAppearance(.openMonoAmber)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched theme → OpenMono Amber")
            return
        }
        if lower.contains("theme steam") || lower.contains("steam deck theme") {
            setAppearance(.steamDeck)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched theme → Steam Deck")
            return
        }
        if lower.contains("theme unreal") || lower.contains("unreal slate") {
            setAppearance(.unrealSlate)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched theme → Unreal Slate")
            return
        }
        if lower.contains("theme spawn") || lower.contains("spawn violet") {
            setAppearance(.spawnNeon)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched theme → Spawn Violet")
            return
        }
        if lower.contains("tokyo") {
            setAppearance(.tokyoNight)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched theme → Tokyo Night")
            return
        }
        if lower.contains("dark mode") || lower.contains("dark theme") || lower.contains("theme terminal") {
            setAppearance(.terminalMono)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched theme → Terminal Mono")
            return
        }
        if lower.contains("light mode") || lower.contains("light theme") || lower.contains("paper") {
            setAppearance(.openMonoPaper)
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched theme → OpenMono Paper")
            return
        }
        if lower == "approve" || lower == "approve relay" || lower == "approve patch" {
            if let pendingPatch = pendingLiveOpsPatches.first {
                approveLiveOpsPatch(pendingPatch.id)
                finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Approved Live-Ops patch from \(pendingPatch.proposedBy)")
            } else if let pendingRelay = relayEvents.first(where: { $0.status == .awaitingApproval }) {
                approveRelayEvent(pendingRelay.id)
                finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Approved Mesh relay \(pendingRelay.fromHandle) → \(pendingRelay.toHandle)")
            } else if let pendingAgent = agents.first(where: { $0.status == .awaitingApproval }) {
                approveAgent(pendingAgent.id)
                finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Approved \(pendingAgent.handle)")
            } else {
                finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "No pending approvals")
            }
            return
        }
        if lower.contains("relay grok") || lower.contains("grok to claude") {
            runMeshRecipe("grok_claude_savi")
            selectedTab = .squad
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Ran Mesh recipe @kai/grok → @you/claude → @you/savi")
            return
        }
        if lower.contains("relay maya") || lower.contains("gpt to ue") || lower.contains("maya to ue") {
            runMeshRecipe("gpt_gemini_ue")
            selectedTab = .squad
            finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Queued @maya/gpt → @you/gemini-ue approval relay")
            return
        }
        if lower.hasPrefix("switch to ") {
            let target = lower.replacingOccurrences(of: "switch to ", with: "")
            if target.contains("unreal") || target.contains("ue") {
                setSurfaceFocus(.unreal)
                finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched active context → Unreal Engine 5")
                return
            } else if target.contains("steam") {
                setSurfaceFocus(.steam)
                finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched active context → Steam")
                return
            } else if target.contains("spawn") {
                setSurfaceFocus(.spawn)
                finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched active context → Spawn")
                return
            } else if target.contains("vr") {
                setSurfaceFocus(.vr)
                finishTrace(cleaned, tier: .t0Grammar, start: start, outcome: "Switched active context → VR / Spatial")
                return
            }
        }
        if lower.hasPrefix("ask savi ") {
            let prompt = String(cleaned.dropFirst("ask savi ".count))
            dispatchAgent("savi", task: prompt)
            finishTrace(cleaned, tier: .t2SemanticBridge, start: start, outcome: "Dispatched @you/savi (Spawn): \(prompt)")
            return
        }
        if lower.hasPrefix("ask claude ") {
            let prompt = String(cleaned.dropFirst("ask claude ".count))
            dispatchAgent("claude_duet", task: prompt)
            finishTrace(cleaned, tier: .t2SemanticBridge, start: start, outcome: "Dispatched @you/claude: \(prompt)")
            return
        }
        if lower.hasPrefix("ask lighting ") || lower.hasPrefix("ask unreal ") {
            let prompt = cleaned.split(separator: " ", maxSplits: 2).last.map(String.init) ?? cleaned
            dispatchAgent("lighting", task: prompt)
            finishTrace(cleaned, tier: .t2SemanticBridge, start: start, outcome: "Dispatched @you/gemini-ue (UE5 :30010): \(prompt)")
            return
        }

        // --- TIER 1 / TIER 3: AX Live Tree OR Vision OCR Target Click ---
        if let number = parseClickNumber(from: lower) {
            if skydiveTargets.isEmpty {
                skydiveTargets = skydiveEngine.scanActiveWindowTargets()
            }
            if let target = skydiveTargets.first(where: { $0.number == number }), target.role == "OCRText" {
                let center = CGPoint(x: target.frame.midX, y: target.frame.midY)
                visionOCR.synthesizeClick(at: center)
                let msg = "Tier-3 OCR Click #\(number) (\(target.title)) at (\(Int(center.x)), \(Int(center.y)))"
                postBanner(msg)
                finishTrace(cleaned, tier: .t3VisionOCR, start: start, outcome: msg)
                return
            }
            let result = skydiveEngine.pressTarget(number: number, targets: skydiveTargets)
            postBanner(result.message)
            finishTrace(cleaned, tier: .t1Accessibility, start: start, outcome: result.message)
            return
        }
        if lower.hasPrefix("press ") || lower.hasPrefix("click ") {
            let label = String(cleaned.dropFirst(6)).trimmingCharacters(in: .whitespaces)
            if skydiveTargets.isEmpty {
                skydiveTargets = skydiveEngine.scanActiveWindowTargets()
            }
            if let result = skydiveEngine.pressTarget(matchingLabel: label, targets: skydiveTargets) {
                postBanner(result.message)
                finishTrace(cleaned, tier: .t1Accessibility, start: start, outcome: result.message)
                return
            }
        }

        // --- TIER 2: macOS Semantic Bridge (AX Window Tiling + NSWorkspace / URI) ---
        if lower.contains("tile left") || lower == "snap left" {
            let res = skydiveEngine.tileFrontmostWindow(.left)
            postBanner(res.message)
            finishTrace(cleaned, tier: .t2SemanticBridge, start: start, outcome: res.message)
            return
        }
        if lower.contains("tile right") || lower == "snap right" {
            let res = skydiveEngine.tileFrontmostWindow(.right)
            postBanner(res.message)
            finishTrace(cleaned, tier: .t2SemanticBridge, start: start, outcome: res.message)
            return
        }
        if lower == "maximize" || lower.contains("tile full") {
            let res = skydiveEngine.tileFrontmostWindow(.maximize)
            postBanner(res.message)
            finishTrace(cleaned, tier: .t2SemanticBridge, start: start, outcome: res.message)
            return
        }
        if lower == "center" || lower.contains("tile center") {
            let res = skydiveEngine.tileFrontmostWindow(.center)
            postBanner(res.message)
            finishTrace(cleaned, tier: .t2SemanticBridge, start: start, outcome: res.message)
            return
        }
        if lower.hasPrefix("join ") {
            let name = lower.replacingOccurrences(of: "join ", with: "")
            if let friend = friends.first(where: { $0.name.lowercased().contains(name) }) {
                joinFriend(friend.id)
                finishTrace(cleaned, tier: .t2SemanticBridge, start: start, outcome: "Joined \(friend.name) in \(friend.surface.displayName)")
                return
            }
        }
        if lower.hasPrefix("launch ") || lower.hasPrefix("play ") {
            let query = lower
                .replacingOccurrences(of: "launch ", with: "")
                .replacingOccurrences(of: "play ", with: "")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if let web = findPlayableWebEntry(matchingVoiceQuery: query) {
                launchPlayableWeb(web)
                recordGameLaunch(gameID: web.id, title: web.title, filePath: nil, isWeb: true)
                glideBridge.recordReversibleLaunch(command: cleaned, openedURL: web.urlString)
                canUndoLastTask = true
                finishTrace(cleaned, tier: .t2SemanticBridge, start: start, outcome: "Launched \(web.title) (\(web.platform.displayName))")
                return
            }
            if let exp = (experiences + steamLibraryItems).first(where: { $0.title.lowercased().contains(query) }) {
                launchExperience(exp)
                recordGameLaunch(gameID: exp.id, title: exp.title, filePath: exp.filePath, isWeb: false)
                glideBridge.recordReversibleLaunch(command: cleaned, openedURL: exp.launchURL?.absoluteString)
                canUndoLastTask = true
                finishTrace(cleaned, tier: .t2SemanticBridge, start: start, outcome: "Launched \(exp.title) (\(exp.surface.shortName))")
                return
            }
        }

        // --- TIER 3–5: GlideCore Visual Automation (Fullscreen Games / No-API Engines via PerceptionEngine + PixelRedactor) ---
        let visualActionPrefixes = ["click ", "double click ", "right click ", "scroll ", "type ", "press ", "focus ", "find ", "open "]
        if visualActionPrefixes.contains(where: { lower.hasPrefix($0) }) {
            Task {
                let outcome = await self.glideBridge.executeEscalatedCommand(cleaned, autoApprove: bypassSafetyGate)
                if outcome.requiresConfirmation, let dsl = outcome.pendingCommand {
                    self.pendingGlideDSLCommand = (dsl, outcome.pendingReason ?? "Glide SafetyGate approval required")
                    self.postBanner("[GLIDE GATE] Allow Once: \(dsl)")
                } else {
                    self.postBanner(outcome.summary)
                }
                self.canUndoLastTask = await self.glideBridge.canUndoLastTask()
                let tokenNote = outcome.inputTokens > 0 ? " (\(outcome.inputTokens) tok)" : " (0 tokens)"
                self.lastExecutedTier = outcome.tier
                self.recordVoiceTrace(
                    utterance: cleaned,
                    tier: outcome.tier,
                    latencyMs: outcome.latencyMs,
                    outcome: outcome.summary + tokenNote,
                    requiresApproval: outcome.requiresConfirmation
                )
            }
            return
        }

        // --- TIER 4: Delta Escalation → Connected Mesh Agent (@you/claude) ---
        dispatchAgent("claude_duet", task: cleaned)
        finishTrace(cleaned, tier: .t4AgentDelta, start: start, outcome: "Escalated open-ended request (delta context, 0 px) → @you/claude")
    }

    private func finishTrace(_ utterance: String, tier: ExecutionTier, start: CFAbsoluteTime, outcome: String) {
        let ms = max(0.1, (CFAbsoluteTimeGetCurrent() - start) * 1000)
        lastExecutedTier = tier
        recordVoiceTrace(utterance: utterance, tier: tier, latencyMs: ms, outcome: outcome, requiresApproval: false)
        logTimeline(kind: .voice, title: "[\(tier.rawValue)] \"\(utterance)\"", detail: outcome)
    }

    private func recordVoiceTrace(
        utterance: String,
        tier: ExecutionTier,
        latencyMs: Double,
        outcome: String,
        requiresApproval: Bool
    ) {
        let trace = VoiceCommandTrace(
            id: UUID().uuidString,
            utterance: utterance,
            tier: tier,
            latencyMs: latencyMs,
            outcome: outcome,
            requiresApproval: requiresApproval,
            timestampLabel: Self.shortTimeString()
        )
        voiceTraces.insert(trace, at: 0)
        if voiceTraces.count > 25 {
            voiceTraces.removeLast()
        }
    }

    func findPlayableWebEntry(matchingVoiceQuery query: String) -> PlayableWebEntry? {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !q.isEmpty else { return nil }
        let discovered = playableWebEntries.first { entry in
            entry.title.lowercased().contains(q)
                || entry.platform.displayName.lowercased().contains(q)
                || entry.platform.domain.lowercased().contains(q)
        }
        return discovered ?? CapslockCatalogService.search(catalogGames, query: q, tag: nil).first
    }

    func parseSetParamVoice(from lower: String) -> (String, Double)? {
        guard lower.hasPrefix("set ") else { return nil }
        let rest = String(lower.dropFirst(4))
        let parts = rest.components(separatedBy: " to ")
        guard parts.count == 2 else { return nil }
        let rawKey = parts[0].trimmingCharacters(in: .whitespaces)
        let rawVal = parts[1].trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "ms", with: "")
        guard let value = Double(rawVal), value.isFinite else { return nil }
        return (rawKey, value)
    }

    private func parseClickNumber(from lower: String) -> Int? {
        let wordsToNumbers: [String: Int] = [
            "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
            "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10
        ]
        let prefixes = ["click ", "press ", "tap ", "number ", "#"]
        for prefix in prefixes where lower.hasPrefix(prefix) {
            let tail = lower.dropFirst(prefix.count).trimmingCharacters(in: .whitespaces)
            if let n = Int(tail) { return n }
            if let n = wordsToNumbers[tail] { return n }
        }
        return nil
    }
}
