import AppKit
import Foundation
import GlideCore

/// Conflict-free runtime mode when coexisting with a standalone `Glide.app` installation.
enum GlideCoexistenceMode: String, Sendable {
    /// Standalone CAPSLOCK running embedded `GlideCore` in-process (isolated under `CAPSLOCK/glide/`).
    case embeddedGlideCore
    /// Standalone `Glide.app` is actively running — CAPSLOCK delegates OS automation, watchers,
    /// and undo over Glide's live Unix socket and avoids duplicate `AXObserver` / hotkey contention.
    case delegatingToGlideApp

    var badgeLabel: String {
        switch self {
        case .embeddedGlideCore: "GLIDECORE EMBEDDED"
        case .delegatingToGlideApp: "GLIDE.APP LINKED"
        }
    }
}

/// Opt-in on-device local voice upgrades backed by `GlideCore` + `FluidAudio`.
enum GlideVoiceUpgrade: String, CaseIterable, Identifiable, Sendable {
    case neuralAEC = "aec"
    case sileroVAD = "silero"
    case smartTurn = "smart-turn"
    case voiceID = "voice-id"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .neuralAEC: "Neural AEC"
        case .sileroVAD: "Silero VAD"
        case .smartTurn: "Smart Turn"
        case .voiceID: "Voice ID"
        }
    }

    var detail: String {
        switch self {
        case .neuralAEC: "Cancels loud game audio from speakers (~19 MB)"
        case .sileroVAD: "CoreML neural voice activity detector (~2 MB)"
        case .smartTurn: "Prosodic end-of-turn detector (~16 MB)"
        case .voiceID: "Speaker lock (macOS 15+, ~8 MB)"
        }
    }
}

struct GlideVoiceUpgradeStatus: Sendable {
    var neuralAECEnabled: Bool = false
    var neuralAECInstalled: Bool = false
    var sileroVADEnabled: Bool = false
    var sileroVADInstalled: Bool = false
    var smartTurnEnabled: Bool = false
    var smartTurnInstalled: Bool = false
    var voiceIDEnabled: Bool = false
    var voiceIDInstalled: Bool = false
    var voiceIDEnrolled: Bool = false
    var parakeetReady: Bool = false
    var vocabCount: Int = 0
}

struct GlideExecutionOutcome: Sendable {
    let ok: Bool
    let tier: ExecutionTier
    let summary: String
    let latencyMs: Double
    let inputTokens: Int
    let sentImage: Bool
    let requiresConfirmation: Bool
    let pendingCommand: String?
    let pendingReason: String?
    let delegatedToGlideApp: Bool
}

struct GlideVisionScanOutcome: Sendable {
    let targets: [SkydiveTarget]
    let diffSummary: String
    let redactedRegions: Int
    let appName: String
    let errorMessage: String?
}

/// Bridges CAPSLOCK cleanly to embedded `GlideCore` (`wrong-nebula/glide`) with automatic
/// conflict-free coexistence when standalone `Glide.app` is installed or actively running.
@MainActor
final class GlideBridgeService {
    var onPartialTranscript: (@MainActor (String) -> Void)?
    var onFinalTranscript: (@MainActor (String) -> Void)?
    var onAudioLevel: (@MainActor (Float) -> Void)?
    var onVoiceStateChanged: (@MainActor (Bool, String?) -> Void)?
    var onSpeakerRejected: (@MainActor (Float) -> Void)?
    var onWatcherStatusChanged: (@MainActor (String?) -> Void)?
    var onWatcherAlert: (@MainActor (String) -> Void)?
    var onWatcherTriggeredCommand: (@MainActor (String) -> Void)?

    private(set) var coexistenceMode: GlideCoexistenceMode = .embeddedGlideCore
    private(set) var isStandaloneGlideInstalled: Bool = false
    private(set) var isStandaloneGlideRunning: Bool = false
    private(set) var activeWatcherSummary: String?
    private(set) var upgradeStatus = GlideVoiceUpgradeStatus()
    private(set) var isListening: Bool = false

    private let glideStore: StateStore
    private let escalationEngine: EscalationEngine
    private let voiceEngine = VoiceEngine()
    private var cachedConfig: GlideConfig
    private var lastBoostedVocabulary: [String] = []
    private var isObservingAX = false

    init() {
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSTemporaryDirectory())
        let isolatedDir = appSupport.appendingPathComponent("CAPSLOCK/glide", isDirectory: true)
        let store = StateStore(baseDirectory: isolatedDir)
        self.glideStore = store
        self.escalationEngine = EscalationEngine(store: store)
        self.cachedConfig = GlideConfig.defaultConfig()
        // Never treat CAPSLOCK itself as a target window; preserve Glide's password-manager exclusions.
        var excluded = Set(self.cachedConfig.excludedBundleIDs)
        excluded.insert("gg.capslock.overlay")
        self.cachedConfig.excludedBundleIDs = Array(excluded).sorted()
        self.cachedConfig.sttEngine = "fluidaudio"
        self.cachedConfig.sttModel = FluidSTTModel.ultra.rawValue

        wireVoiceCallbacks()
        wireWatcherCallbacks()
    }

    // MARK: - Conflict-Free Coexistence Detection

    /// Probes for an installed or actively running standalone `Glide.app` without blocking UI.
    /// When `Glide.app` is live on its Unix socket, CAPSLOCK avoids starting a second `AXObserver`
    /// and routes OS automation, watchers, and undo through Glide's daemon.
    func refreshCoexistence() {
        let fm = FileManager.default
        let homeApps = fm.homeDirectoryForCurrentUser.appendingPathComponent("Applications/Glide.app").path
        let installed = fm.fileExists(atPath: "/Applications/Glide.app") || fm.fileExists(atPath: homeApps)
        isStandaloneGlideInstalled = installed

        let processRunning = NSWorkspace.shared.runningApplications.contains { app in
            let name = app.localizedName?.lowercased() ?? ""
            let bid = app.bundleIdentifier?.lowercased() ?? ""
            return name == "glide" || name == "glideapp" || bid.contains("dev.glide")
        }

        let socketPath = GlideConfig.defaultSocketPath()
        let socketExists = fm.fileExists(atPath: socketPath)

        Task.detached(priority: .utility) { [socketPath, processRunning, socketExists] in
            var liveDaemon = false
            if processRunning || socketExists {
                if let resp = DaemonClient.send(
                    DaemonRequest(method: "ping"),
                    socketPath: socketPath,
                    timeoutSeconds: 1
                ), resp.ok {
                    liveDaemon = true
                }
            }
            await MainActor.run { [weak self] in
                guard let self else { return }
                self.isStandaloneGlideRunning = liveDaemon
                self.coexistenceMode = liveDaemon ? .delegatingToGlideApp : .embeddedGlideCore
                if !liveDaemon && !self.isObservingAX {
                    AXLiveCache.shared.startObserving()
                    self.isObservingAX = true
                }
            }
        }

        Task {
            await loadSavedConfigAndRefreshStatus()
        }
    }

    var statusSummary: String {
        switch coexistenceMode {
        case .delegatingToGlideApp:
            return "Glide.app detected · delegating via IPC (conflict-free)"
        case .embeddedGlideCore:
            if isStandaloneGlideInstalled {
                return "GlideCore embedded (Glide.app installed, idle)"
            }
            return "GlideCore embedded · Parakeet Ultra ANE"
        }
    }

    var sttSummaryLabel: String {
        var parts: [String] = [upgradeStatus.parakeetReady ? "FluidAudio Parakeet Ultra (ANE)" : "Parakeet Ultra ANE + Apple Fallback"]
        if upgradeStatus.neuralAECEnabled { parts.append("AEC") }
        if upgradeStatus.sileroVADEnabled { parts.append("VAD") }
        if upgradeStatus.smartTurnEnabled { parts.append("Turn") }
        if upgradeStatus.voiceIDEnabled { parts.append("VoiceID") }
        if upgradeStatus.vocabCount > 0 { parts.append("\(upgradeStatus.vocabCount) vocab") }
        return parts.joined(separator: " · ")
    }

    // MARK: - Voice PTT (FluidAudio Parakeet Ultra + Custom Vocabulary + Opt-In Upgrades)

    private func wireVoiceCallbacks() {
        voiceEngine.onPartialTranscript = { [weak self] text in
            self?.onPartialTranscript?(text)
        }
        voiceEngine.onFinalTranscript = { [weak self] text in
            self?.isListening = false
            self?.onVoiceStateChanged?(false, nil)
            self?.onFinalTranscript?(text)
        }
        voiceEngine.onAudioLevel = { [weak self] level in
            self?.onAudioLevel?(level)
        }
        voiceEngine.onStateChange = { [weak self] active in
            self?.isListening = active
            self?.onVoiceStateChanged?(active, nil)
        }
        voiceEngine.onSpeakerRejected = { [weak self] score in
            self?.onSpeakerRejected?(score)
        }
    }

    private func wireWatcherCallbacks() {
        LocalWatcherManager.shared.onStatusChange = { [weak self] summary in
            self?.activeWatcherSummary = summary
            self?.onWatcherStatusChanged?(summary)
        }
    }

    /// Refreshes decode-time custom vocabulary with game titles, friends, and AI agent handles.
    func updateCustomVocabulary(_ terms: [String]) {
        let cleaned = Array(
            Set(
                terms
                    .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
                    .filter { $0.count >= 2 && $0.count <= 48 }
            )
        ).sorted()
        guard cleaned != lastBoostedVocabulary else { return }
        lastBoostedVocabulary = cleaned
        upgradeStatus.vocabCount = cleaned.count

        // Only push vocabulary to FluidAudio when Parakeet is already loaded in memory (zero silent download!).
        Task {
            let ready = await FluidAudioSTT.shared.isReady(for: .ultra)
            await MainActor.run {
                self.upgradeStatus.parakeetReady = ready
            }
            if ready {
                try? await FluidAudioSTT.shared.ensureLoaded(model: .ultra, extraVocab: cleaned)
            }
        }
    }

    /// Explicitly downloads & warms FluidAudio Parakeet Ultra CoreML onto the Apple Neural Engine.
    func warmParakeetUltraModel(progress: @escaping @MainActor (String) -> Void) {
        let vocab = lastBoostedVocabulary
        progress("Downloading / warming FluidAudio Parakeet Ultra (ANE)...")
        Task {
            do {
                try await FluidAudioSTT.shared.ensureLoaded(model: .ultra, extraVocab: vocab)
                await MainActor.run {
                    self.upgradeStatus.parakeetReady = true
                    progress("Parakeet Ultra ANE ready (\(vocab.count) boosted game/friend/agent terms)")
                }
            } catch {
                await MainActor.run {
                    progress("Parakeet setup failed (Apple ANE fallback active): \(error.localizedDescription)")
                }
            }
        }
    }

    func toggleVoicePTT() {
        if isListening || voiceEngine.isListening {
            voiceEngine.stop(commit: true)
            isListening = false
            onVoiceStateChanged?(false, nil)
            return
        }

        // Speculatively warm AX tree while user starts speaking (unless Glide.app already owns it).
        if coexistenceMode == .embeddedGlideCore {
            AXLiveCache.shared.warmFrontmost()
        }

        do {
            try voiceEngine.start(config: cachedConfig, pushToTalk: true)
            isListening = true
            onVoiceStateChanged?(true, nil)
        } catch {
            isListening = false
            onVoiceStateChanged?(false, "Glide Voice PTT failed: \(error.localizedDescription)")
        }
    }

    func cancelVoicePTT() {
        if isListening || voiceEngine.isListening {
            voiceEngine.stop(commit: false)
        }
        isListening = false
        onVoiceStateChanged?(false, nil)
    }

    func setVoiceUpgrade(_ upgrade: GlideVoiceUpgrade, enabled: Bool) {
        switch upgrade {
        case .neuralAEC:
            cachedConfig.useNeuralAEC = enabled
            SpeechEnhancerController.shared.setEnabled(enabled)
        case .sileroVAD:
            cachedConfig.useSileroVAD = enabled
            SileroVADController.shared.setEnabled(enabled)
        case .smartTurn:
            cachedConfig.useSmartTurn = enabled
            SmartTurnController.shared.setEnabled(enabled)
        case .voiceID:
            cachedConfig.useVoiceID = enabled
            SpeakerVerifierController.shared.setEnabled(enabled)
        }
        let cfg = cachedConfig
        Task {
            try? await glideStore.saveConfig(cfg)
            await refreshUpgradeStatus()
        }
    }

    func setupVoiceUpgrade(_ upgrade: GlideVoiceUpgrade, onProgress: @escaping @MainActor (String) -> Void) {
        onProgress("Setting up \(upgrade.label)...")
        Task {
            switch upgrade {
            case .neuralAEC:
                let ok = await SpeechEnhancerController.shared.downloadModelIfNeeded(progress: onProgress)
                if ok {
                    await MainActor.run { self.setVoiceUpgrade(.neuralAEC, enabled: true) }
                    onProgress("Neural AEC ready — speaker game audio echo suppression active")
                } else {
                    onProgress("Neural AEC download did not complete")
                }
            case .sileroVAD:
                let ok = await SileroVADController.shared.downloadAndLoad()
                if ok {
                    await MainActor.run { self.setVoiceUpgrade(.sileroVAD, enabled: true) }
                    onProgress("Silero VAD CoreML model ready")
                } else {
                    onProgress("Silero VAD setup failed")
                }
            case .smartTurn:
                do {
                    try await SmartTurnController.shared.downloadAndLoad()
                    await MainActor.run { self.setVoiceUpgrade(.smartTurn, enabled: true) }
                    onProgress("Smart Turn v3.2 prosodic end-of-turn detector ready")
                } catch {
                    onProgress("Smart Turn setup failed: \(error.localizedDescription)")
                }
            case .voiceID:
                guard SpeakerVerifierController.isSupportedOnThisOS else {
                    onProgress("Voice ID requires macOS 15+")
                    return
                }
                let ok = await SpeakerVerifierController.shared.downloadModelIfNeeded(progress: onProgress)
                if ok {
                    await MainActor.run { self.setVoiceUpgrade(.voiceID, enabled: true) }
                    onProgress("Voice ID CoreML model ready (enroll 3 clips in Settings to lock speaker)")
                } else {
                    onProgress("Voice ID setup failed")
                }
            }
            await refreshUpgradeStatus()
        }
    }

    // MARK: - Push-Based AXLiveCache + Tier-3 Vision OCR + PixelRedactor

    /// Fast push-based T1 Accessibility target scan using `AXLiveCache` (~0.1–5 ms warm lookup).
    func scanAXTargetsFast() -> (appName: String, targets: [SkydiveTarget])? {
        guard AXIsProcessTrusted() else { return nil }
        guard let front = NSWorkspace.shared.frontmostApplication else { return nil }
        let frontName = front.localizedName ?? "Desktop"
        let frontBundle = front.bundleIdentifier
        if PrivacyPolicy.isPrivacyProtected(
            appName: frontName,
            bundleID: frontBundle,
            excludedBundleIDs: cachedConfig.excludedBundleIDs
        ) {
            return nil
        }

        let elements: [ScreenElement]
        if let cached = AXLiveCache.shared.cachedTree(for: front.processIdentifier), !cached.elements.isEmpty {
            elements = cached.elements
        } else {
            let read = AccessibilityReader.readFrontmost(excludedBundleIDs: cachedConfig.excludedBundleIDs)
            guard !read.elements.isEmpty else { return nil }
            AXLiveCache.shared.warmFrontmost()
            elements = read.elements
        }

        let mapped = elements.prefix(18).enumerated().map { idx, el in
            SkydiveTarget(
                id: idx + 1,
                number: idx + 1,
                title: el.label.isEmpty ? el.role : el.label,
                role: el.role,
                frame: CGRect(x: el.frame.x, y: el.frame.y, width: el.frame.width, height: el.frame.height),
                isSimulated: false
            )
        }
        return (frontName, mapped)
    }

    /// Runs Glide's `PerceptionEngine` (persistent `ScreenCaptureKit` + `FrameDiffer` 8×6 tile-diff
    /// + single-pass ANE `VisionOCR` + `PixelRedactor` secret masking).
    func scanTier3VisionOCR(forceRefresh: Bool) async -> GlideVisionScanOutcome {
        guard CGPreflightScreenCaptureAccess() else {
            return GlideVisionScanOutcome(
                targets: [],
                diffSummary: "Screen Recording required",
                redactedRegions: 0,
                appName: "Screen",
                errorMessage: "Screen Recording permission required — enable CAPSLOCK in Privacy & Security → Screen Recording"
            )
        }
        if forceRefresh {
            await escalationEngine.perception.reset()
        }
        let obs = await escalationEngine.perception.observe(
            config: cachedConfig,
            includeOCR: true,
            includeImage: false,
            forceFullImage: forceRefresh
        )
        let targets = obs.snapshot.elements.prefix(24).enumerated().map { idx, el in
            SkydiveTarget(
                id: idx + 1,
                number: idx + 1,
                title: el.label.isEmpty ? el.role : el.label,
                role: el.source == .visionOCR ? "OCRText" : el.role,
                frame: CGRect(x: el.frame.x, y: el.frame.y, width: el.frame.width, height: el.frame.height),
                isSimulated: false
            )
        }
        let regionCount = obs.snapshot.changedRegions.count
        let redactedSuffix = obs.redactedRegions > 0 ? " · \(obs.redactedRegions) secrets masked" : ""
        let summary = "\(regionCount) ROI · \(String(format: "%.0f", obs.durationMs))ms"
            + (obs.unchanged ? " (cached)" : "")
            + redactedSuffix
        return GlideVisionScanOutcome(
            targets: targets,
            diffSummary: summary,
            redactedRegions: obs.redactedRegions,
            appName: obs.snapshot.appName,
            errorMessage: nil
        )
    }

    // MARK: - Zero-Token Local Screen Watchers (`LocalWatcherManager`)

    nonisolated static func isCancelWatchersCommand(_ raw: String) -> Bool {
        LocalWatcherManager.isCancelWatchersCommand(raw)
    }

    nonisolated static func parseWatchCommand(_ raw: String) -> LocalWatchSpec? {
        LocalWatcherManager.parseWatchCommand(raw)
    }

    func startWatcher(rawCommand: String, spec: LocalWatchSpec) -> String {
        if coexistenceMode == .delegatingToGlideApp {
            let socketPath = GlideConfig.defaultSocketPath()
            Task.detached(priority: .userInitiated) {
                _ = DaemonClient.send(
                    DaemonRequest(method: "watch", params: ["text": .string(rawCommand)]),
                    socketPath: socketPath,
                    timeoutSeconds: 4
                )
            }
            activeWatcherSummary = "Glide.app watching: \(spec.label)"
            onWatcherStatusChanged?(activeWatcherSummary)
            return "Delegated watcher to Glide.app: \(spec.label) ($0 local polling)"
        }

        LocalWatcherManager.shared.startWatcher(
            spec,
            config: cachedConfig,
            onAlert: { [weak self] msg in
                self?.onWatcherAlert?(msg)
            },
            onTriggeredCommand: { [weak self] followUp in
                self?.onWatcherTriggeredCommand?(followUp)
            }
        )
        activeWatcherSummary = LocalWatcherManager.shared.activeSummary
        return "Armed $0 screen watcher: \(spec.label) (auto-pauses on password managers)"
    }

    func cancelWatchers() -> String {
        if coexistenceMode == .delegatingToGlideApp {
            let socketPath = GlideConfig.defaultSocketPath()
            Task.detached(priority: .userInitiated) {
                _ = DaemonClient.send(
                    DaemonRequest(method: "watchers.cancel"),
                    socketPath: socketPath,
                    timeoutSeconds: 3
                )
            }
            activeWatcherSummary = nil
            onWatcherStatusChanged?(nil)
            return "Cancelled Glide.app screen watchers"
        }

        let hadActive = LocalWatcherManager.shared.isWatching
        LocalWatcherManager.shared.cancelAll()
        activeWatcherSummary = nil
        return hadActive ? "Stopped active screen watcher" : "No active screen watcher"
    }

    // MARK: - Multi-Step Rewind (`ActionJournal`)

    nonisolated static func isRewindCommand(_ raw: String) -> Bool {
        ActionJournal.isRewindCommand(raw)
    }

    func canUndoLastTask() async -> Bool {
        if coexistenceMode == .delegatingToGlideApp { return true }
        return ActionJournal.shared.canUndoLastTask
    }

    func rewindLastTask() async -> String {
        if coexistenceMode == .delegatingToGlideApp {
            let socketPath = GlideConfig.defaultSocketPath()
            return await Task.detached(priority: .userInitiated) {
                if let resp = DaemonClient.send(
                    DaemonRequest(method: "undo"),
                    socketPath: socketPath,
                    timeoutSeconds: 8
                ), resp.ok, case .object(let obj) = resp.result, let msg = obj["message"]?.stringValue {
                    return "Glide.app rewind: \(msg)"
                }
                return "Glide.app had no reversible task to rewind"
            }.value
        }
        return await ActionJournal.shared.rewindLastTask()
    }

    /// Records a CAPSLOCK-originated URL/app launch into `ActionJournal` so `"undo all of that"` can rewind it.
    func recordReversibleLaunch(command: String, openedURL: String?) {
        guard coexistenceMode == .embeddedGlideCore else { return }
        let front = NSWorkspace.shared.frontmostApplication
        let priorBundle = front?.bundleIdentifier
        let priorName = front?.localizedName
        ActionJournal.shared.beginTask(
            command: command,
            priorFrontmostBundleID: priorBundle,
            priorFrontmostName: priorName
        )
        if let openedURL, !openedURL.isEmpty {
            ActionJournal.shared.record(.openedURL(url: openedURL))
        }
        _ = ActionJournal.shared.finishTask()
    }

    // MARK: - T0–T5 Delta Visual Escalation Engine

    func executeEscalatedCommand(
        _ request: String,
        autoApprove: Bool = false,
        forceVision: Bool = false
    ) async -> GlideExecutionOutcome {
        let start = CFAbsoluteTimeGetCurrent()

        if coexistenceMode == .delegatingToGlideApp {
            let socketPath = GlideConfig.defaultSocketPath()
            let resp = await Task.detached(priority: .userInitiated) {
                DaemonClient.send(
                    DaemonRequest(
                        method: "do",
                        params: [
                            "text": .string(request),
                            "autoApprove": .bool(autoApprove),
                            "forceVision": .bool(forceVision)
                        ]
                    ),
                    socketPath: socketPath,
                    timeoutSeconds: 15
                )
            }.value
            let ms = (CFAbsoluteTimeGetCurrent() - start) * 1000
            if let resp, resp.ok {
                let summary: String
                if case .object(let obj) = resp.result, let s = obj["summary"]?.stringValue, !s.isEmpty {
                    summary = s
                } else {
                    summary = "Executed via Glide.app"
                }
                return GlideExecutionOutcome(
                    ok: true,
                    tier: .t4AgentDelta,
                    summary: "Glide.app: \(summary)",
                    latencyMs: ms,
                    inputTokens: 0,
                    sentImage: false,
                    requiresConfirmation: false,
                    pendingCommand: nil,
                    pendingReason: nil,
                    delegatedToGlideApp: true
                )
            }
            return GlideExecutionOutcome(
                ok: false,
                tier: .t4AgentDelta,
                summary: resp?.error ?? "Glide.app IPC unavailable",
                latencyMs: ms,
                inputTokens: 0,
                sentImage: false,
                requiresConfirmation: false,
                pendingCommand: nil,
                pendingReason: nil,
                delegatedToGlideApp: true
            )
        }

        let res = await escalationEngine.run(
            request: request,
            modeOverride: nil,
            providerOverride: nil,
            practiceMode: false,
            autoApprove: autoApprove,
            forceVision: forceVision
        )
        let mappedTier = Self.mapTier(res.tier)
        let needsConfirm = res.pendingCommand != nil || res.steps.contains(where: \.requiresConfirmation)
        return GlideExecutionOutcome(
            ok: res.steps.last?.ok ?? !res.summary.isEmpty,
            tier: mappedTier,
            summary: res.summary,
            latencyMs: max(0.1, res.totalMs),
            inputTokens: res.totalInputTokens,
            sentImage: res.sentImage,
            requiresConfirmation: needsConfirm,
            pendingCommand: res.pendingCommand,
            pendingReason: res.pendingReason,
            delegatedToGlideApp: false
        )
    }

    func approvePendingGlideCommand(_ dslCommand: String) async -> (ok: Bool, message: String) {
        let step = await escalationEngine.approveAndExecute(dslLine: dslCommand)
        return (step.ok, step.message)
    }

    func emergencyStopAll() {
        cancelVoicePTT()
        _ = cancelWatchers()
        Task {
            await escalationEngine.cancel()
        }
        if coexistenceMode == .delegatingToGlideApp {
            let socketPath = GlideConfig.defaultSocketPath()
            Task.detached(priority: .userInitiated) {
                _ = DaemonClient.send(DaemonRequest(method: "stop"), socketPath: socketPath, timeoutSeconds: 2)
            }
        }
    }

    // MARK: - Internal Helpers

    private func loadSavedConfigAndRefreshStatus() async {
        var loaded = await glideStore.loadConfig()
        var excluded = Set(loaded.excludedBundleIDs)
        excluded.insert("gg.capslock.overlay")
        loaded.excludedBundleIDs = Array(excluded).sorted()
        loaded.sttEngine = "fluidaudio"
        if loaded.sttModel.isEmpty {
            loaded.sttModel = FluidSTTModel.ultra.rawValue
        }
        cachedConfig = loaded
        SileroVADController.shared.setEnabled(loaded.useSileroVAD)
        SpeechEnhancerController.shared.setEnabled(loaded.useNeuralAEC)
        SmartTurnController.shared.setEnabled(loaded.useSmartTurn)
        SpeakerVerifierController.shared.setEnabled(loaded.useVoiceID)
        await refreshUpgradeStatus()
    }

    func refreshUpgradeStatus() async {
        let parakeetReady = await FluidAudioSTT.shared.isReady(for: .ultra)
        upgradeStatus = GlideVoiceUpgradeStatus(
            neuralAECEnabled: cachedConfig.useNeuralAEC,
            neuralAECInstalled: SpeechEnhancerController.isModelCachedOnDisk(),
            sileroVADEnabled: cachedConfig.useSileroVAD,
            sileroVADInstalled: SileroVADController.isModelCachedOnDisk(),
            smartTurnEnabled: cachedConfig.useSmartTurn,
            smartTurnInstalled: SmartTurnController.isModelCachedOnDisk(),
            voiceIDEnabled: cachedConfig.useVoiceID,
            voiceIDInstalled: SpeakerVerifierController.isModelCachedOnDisk(),
            voiceIDEnrolled: SpeakerVerifierController.shared.isEnrolled,
            parakeetReady: parakeetReady,
            vocabCount: lastBoostedVocabulary.count
        )
    }

    private static func mapTier(_ t: GlideCore.EscalationTier) -> ExecutionTier {
        switch t {
        case .localGrammar: return .t0Grammar
        case .accessibility: return .t1Accessibility
        case .macOSBridge: return .t2SemanticBridge
        case .visionOCR: return .t3VisionOCR
        case .textPlanner: return .t4AgentDelta
        case .roiVision: return .t5VisualROI
        }
    }
}
