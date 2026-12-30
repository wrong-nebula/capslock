import AppKit
import Foundation

@MainActor
@Observable
final class ShiftStore {
    var activeSurface: SurfaceKind = .unreal
    var frontmostAppName: String = "Desktop"
    var manualSurfaceOverride: SurfaceKind? = nil
    var runningSurfaces: Set<SurfaceKind> = []

    var selectedTab: OverlayTab = .play
    var selectedStudioSubTab: StudioSubTab = .voiceSkydive
    var showLiveOpsDrawer: Bool = false
    var appearance: OverlayAppearance = .terminalMono
    var activeShortcut: HotKeyShortcut = .controlShiftSpace
    var activeVoiceShortcut: HotKeyShortcut? = nil
    var isRecordingShortcut: Bool = false
    var searchQuery: String = ""
    var selectedCommandID: String?
    var showCommandActionPanel: Bool = false
    var commandFrecency: [String: CommandFrecencyEntry] = [:]

    var isOverlayVisible: Bool = false
    var isMicMuted: Bool = false
    var isStreamingViewport: Bool = false
    var hudPins = HUDPinSettings()

    var unrealRemoteControlOnline: Bool = false
    var obsWebSocketOnline: Bool = false

    var friends: [FriendPresence] = []
    var agents: [AIAgent] = []
    var relayEvents: [AgentRelayEvent] = []
    var experiences: [ExperienceItem] = []
    var integrations: [IntegrationSpec] = []

    /// Studio → Publish
    @ObservationIgnored lazy var publish = PublishModel()

    // Voice & Skydive (GlideCore embedded + conflict-free Glide.app coexistence)
    var isVoiceListening: Bool = false
    var voiceAudioLevel: Float = 0
    var liveTranscript: String = ""
    var sttEngineLabel: String = "Parakeet Ultra ANE + Apple Fallback"
    var showSkydiveHints: Bool = false
    var skydiveTargets: [SkydiveTarget] = []
    var lastExecutedTier: ExecutionTier = .t0Grammar
    var lastUtterance: String?
    var voiceTraces: [VoiceCommandTrace] = []
    var pendingSafetyUtterance: (utterance: String, reason: String)?
    var pendingGlideDSLCommand: (dsl: String, reason: String)?
    var glideCoexistenceMode: GlideCoexistenceMode = .embeddedGlideCore
    var glideStatusSummary: String = "GlideCore embedded · Parakeet Ultra ANE"
    var activeWatcherSummary: String? = nil
    var glideVoiceUpgrades = GlideVoiceUpgradeStatus()
    var canUndoLastTask: Bool = false

    // Power Features: Daemon, MCP Auto-Import, Vision OCR, Gamepad, Workflows, Extensions, Timeline
    var isLocalDaemonOnline: Bool = false
    var discoveredMCPServers: [DiscoveredMCPServer] = []
    var userExtensions: [UserExtensionManifest] = []
    var workflows: [ShiftWorkflow] = []
    var activeWorkflowIDs: Set<String> = []
    var timelineEvents: [TimelineEvent] = []
    var connectedGamepads: [String] = []
    var lastVisionDiffSummary: String = "Idle (0% GPU)"

    // Cross-Platform Live-Ops & Async Multiplayer (#5)
    var activeLiveSession = LiveGameSession(
        gameId: "swingverse", title: "Swingverse", platform: "swingverse.app",
        url: "https://swingverse.app/", seed: "2026-12-25", tunables: [], score: 0, elapsedMs: 0, deltaMs: 0,
        rivalName: "Maya Lin", dailyRank: 1, runState: "idle", isConnectedLive: false
    )
    var liveParamsVersion: Int = 1
    var ghostRuns: [GhostRun] = []
    var ghostChallenges: [GhostChallenge] = []
    var pendingLiveOpsPatches: [PendingLiveOpsPatch] = []
    var playableWebEntries: [PlayableWebEntry] = []

    // Game Library (the capslock.run catalog, in the app)
    var catalogGames: [PlayableWebEntry] = []
    var catalogTags: [String] = []
    var catalogQuery = ""
    var isBrowsingLibrary = false
    var catalogTag: String?
    var catalogUpdatedAt = Date.distantPast
    var isLoadingCatalog = false
    @ObservationIgnored var catalogRefresh: Task<Void, Never>?
    var catalogLoadFailed = false
    var shareUsageStats = true

    /// Port the local bridge is really listening on (1337, or 4820 when 1337 is taken).
    var daemonPort = LocalMeshDaemonService.preferredPort

    // Recommendation Engine & Learned Local Taste Profile
    var selectedMood: RecommendationMood = .auto
    var tasteProfile: TasteProfile = .initial
    var recommendedWorlds: [WorldRecommendation] = []

    // Foundry-inspired generation-stamped bitmask search coordinator & home snapshot cache
    let searchCoordinator = CommandSearchCoordinator()

    // Launcher Power State (Favorites, Playtime, Sort, Density, Detail Drawer, Game Mode)
    var libraryStats: [String: GameLibraryStats] = [:]
    var cachedContinuePlayingTargets: [GameDetailTarget] = []
    var librarySort: LibrarySortOrder = .smart
    var compactGridMode: Bool = false
    var autoHideOnLaunch: Bool = false
    var selectedGameDetail: GameDetailTarget? = nil

    // Chrome App Mode + Real Playtime + Big-Picture Nav + Media Captures
    var webAppModeEnabled: Bool = true
    var preferredBrowserID: String = "chrome"
    var preferredChromeProfile: String = "Default"
    var availableBrowsers: [WebBrowserLauncherService.BrowserApp] = []
    var availableChromeProfiles: [WebBrowserLauncherService.ChromeProfile] = []
    var runningGameIDs: Set<String> = []
    var focusedPlayItemID: String? = nil
    var orderedPlayItemIDs: [String] = []
    var selectedGameCaptures: [CapturedMediaItem] = []

    // Social Graph & Friend Discovery (GitHub, X, Bluesky, Steam Friends, Discord RPC, Twitch)
    var socialAccounts: [String: SocialAccountProfile] = [:]
    var discoveredCandidates: [DiscoveredFriendCandidate] = []
    var isSyncingSocial: Bool = false
    var pendingSteamSignIn: SteamAccountService.PendingSignIn?
    var steamLibrary: SteamLibrarySnapshot?
    var steamLibraryItems: [ExperienceItem] = []
    var isLoadingSteamLibrary = false
    var discordRPCEnabled: Bool = true
    var isDiscordRPCConnected: Bool = false
    var socialLastSyncAt: Date? = nil

    // Extended Integrations: Music (Spotify / Apple Music), CoreAudio Devices, OBS v5 Scenes
    var nowPlayingTrack: NowPlayingTrack? = nil
    var availableAudioDevices: [AudioDeviceInfo] = []
    var activeAudioOutputUID: String? = nil
    var activeAudioInputUID: String? = nil
    var obsScenes: [String] = []

    // Real-Time Party Relay (Cloudflare Durable Objects + CryptoKit AES-256-GCM E2EE)
    var partyRelayState: PartyRelayConnectionState = .localOnly
    var partyRoomCode: String = "capslock-squad"
    var partyRelayURL: String = ""
    var partyMessages: [PartyChatMessage] = []
    var partyOnlinePeers: [PartyOnlinePeer] = []
    var activeIncomingPing: PartyIncomingPing? = nil
    var activeDMFriendName: String? = nil

    // clay.now Platform VoiceRoomDO + WebRTC Opus Voice
    var isVoiceRoomJoined: Bool = false
    var voiceRoomStatus: String = "Voice Idle"
    var voicePeers: [PartyVoicePeer] = []
    var isLocalVoiceSpeaking: Bool = false
    var isVoiceDeafened: Bool = false

    // Physical Caps Lock Trigger, Launch at Login, Clean Production Mode, Real Local Agent CLIs
    var capsLockTriggerEnabled: Bool = false
    var launchAtLoginEnabled: Bool = false
    var hideDemoData: Bool = false
    var installedAgentCLIs: [LocalAgentRunnerService.DetectedCLI] = []

    // Clips (last 30 seconds of the running game)
    var clipsEnabled: Bool = false
    var clipState: ClipRecorderState = .off
    var activeClipShortcut: HotKeyShortcut? = nil
    var isSavingClip: Bool = false

    var statusBanner: String?

    private let surfaceDetector = ActiveSurfaceDetector()
    private let steamScanner = SteamLibraryScanner()
    private let unrealScanner = UnrealProjectScanner()
    private let spawnBridge = SpawnBridgeService()
    let externalService = ExternalIntegrationsService()
    private let meshRelayService = AgentMeshRelayService()
    let voiceService = VoiceControlService()
    let glideBridge = GlideBridgeService()
    let skydiveEngine = SkydiveEngineService()
    let safetyGate = SafetyGate()
    let localDaemon = LocalMeshDaemonService()
    let mcpDiscovery = MCPConfigDiscoveryService()
    let visionOCR = ScreenVisionOCRService()
    let gamepadService = GamepadControllerService()
    let workflowEngine = WorkflowEngineService()
    let extensionLoader = ExtensionLoaderService()
    let timelineService = SessionTimelineService()
    let webDiscovery = PlayableWebDiscoveryService()
    let catalogService = CapslockCatalogService()
    let usageStats = UsageStatsService()
    let recommendationEngine = WorldRecommendationEngine()
    let universalScanner = UniversalGameLibraryScanner()
    let libraryStatsService = LibraryStatsService()
    let browserLauncher = WebBrowserLauncherService()
    let playtimeTracker = PlaytimeTrackerService()
    let mediaGallery = GameMediaGalleryService()
    let clipRecorder = ClipRecorderService()
    let socialKeychain = SocialKeychainService()
    let githubSocialService = GitHubSocialService()
    let steamSocialService = SteamSocialService()
    let steamAccountService = SteamAccountService()
    let discordRPCService = DiscordRPCService()
    let socialPersistence = SocialGraphPersistenceService()
    let blueskySocialService = BlueskySocialService()
    let musicService = NowPlayingMusicService()
    let audioDeviceService = CoreAudioDeviceService()
    let obsWSService = OBSWebSocketService()
    let twitchLiveService = TwitchLiveService()
    let partyRelayService = PartyRelayService()
    let partyVoiceService = PartyVoiceService()
    let nativeMessageFallback = NativeMessageFallbackService()
    let capsLockTrigger = CapsLockHardwareTriggerService()
    let launchAtLoginService = LaunchAtLoginService()
    let localAgentRunner = LocalAgentRunnerService()

    private var tickerTask: Task<Void, Never>?
    private var bannerClearTask: Task<Void, Never>?
    private var lastDiskDiscoveryAt: Date = .distantPast
    private var isScanningDisk: Bool = false
    private var tickerIsIdleSleeping: Bool = false
    private var workspaceObservers: [NSObjectProtocol] = []
    private var installedAppFlags: Set<String> = []
    private var cachedUnifiedCommands: [ShiftCommand] = []
    private var cachedUnifiedCommandsKey: Int = 0

    var onToggleOverlay: (() -> Void)?
    var onDismissOverlay: (() -> Void)?
    var onHUDSettingsChanged: (() -> Void)?
    var onAppearanceChanged: (() -> Void)?
    var onUpdateHotKey: ((HotKeyShortcut) -> Bool)?
    var onSkydiveHintsChanged: (() -> Void)?
    var onClipsEnabledChanged: ((Bool) -> HotKeyShortcut?)?

    private static let shortcutDefaultsKey = "dev.shift.overlay.hotkey"
    private static let themeDefaultsKey = "dev.shift.overlay.theme"
    private static let hideDemoDefaultsKey = "gg.capslock.overlay.hideDemoData"
    private static let capsLockTriggerDefaultsKey = "gg.capslock.overlay.capsLockTrigger"
    private static let frecencyDefaultsKey = "gg.capslock.overlay.commandFrecency"
    private static let hudPinsDefaultsKey = "gg.capslock.overlay.hudPins"
    private static let seededDemoFriendIDs: Set<String> = ["maya", "kai", "sora", "devon"]

    struct CommandFrecencyEntry: Codable, Sendable, Equatable {
        var count: Int
        var lastUsedAt: TimeInterval

        /// Exponential half-life frecency score (~7-day half-life, matching Raycast/browser frecency).
        func score(now: TimeInterval = Date().timeIntervalSince1970) -> Double {
            let ageSeconds = max(0, now - lastUsedAt)
            let halfLifeSeconds: Double = 7 * 24 * 3600
            let decay = pow(0.5, ageSeconds / halfLifeSeconds)
            return Double(max(1, count)) * (0.25 + 0.75 * decay)
        }
    }

    init() {
        if let raw = UserDefaults.standard.string(forKey: Self.themeDefaultsKey),
           let savedTheme = OverlayAppearance(rawValue: raw) {
            appearance = savedTheme
        }
        if let fData = UserDefaults.standard.data(forKey: Self.frecencyDefaultsKey),
           let savedFrecency = try? JSONDecoder().decode([String: CommandFrecencyEntry].self, from: fData) {
            commandFrecency = savedFrecency
        }
        if let hData = UserDefaults.standard.data(forKey: Self.hudPinsDefaultsKey),
           let savedHUD = try? JSONDecoder().decode(HUDPinSettings.self, from: hData) {
            hudPins = savedHUD
        }
        hideDemoData = UserDefaults.standard.bool(forKey: Self.hideDemoDefaultsKey)
        launchAtLoginEnabled = launchAtLoginService.isEnabled
        shareUsageStats = usageStats.isEnabled
        seedInitialData()
        setupLibraryStats()
        setupVoiceAndSkydive()
        setupLiveOps()
        setupSocialGraph()
        setupPowerFeatures()
        setupExtendedIntegrations()
        setupPartyRelay()
        setupHardwareAndCLIs()
        setupRecommendations()
        rebuildContinuePlayingTargets()
        refreshSystemDiscovery(forceDiskScan: true)
        startEventDrivenSurfaceTracking()
        startBackgroundTickers()
    }

    var palette: ShiftPalette {
        ShiftPalette(appearance: appearance)
    }

    var effectiveSurface: SurfaceKind {
        manualSurfaceOverride ?? activeSurface
    }

    var visibleFriends: [FriendPresence] {
        guard hideDemoData else { return friends }
        return friends.filter { !Self.seededDemoFriendIDs.contains($0.id) }
    }

    var ownAgents: [AIAgent] {
        agents.filter { !$0.isExternalFriendAgent }
    }

    var friendAgents: [AIAgent] {
        let base = agents.filter(\.isExternalFriendAgent)
        guard hideDemoData else { return base }
        return base.filter { !["maya_gpt", "kai_grok", "sora_muse"].contains($0.id) }
    }

    var activeMeshVendorCount: Int {
        Set(agents.filter(\.inParty).map(\.vendor)).count
    }

    var activeWorkingAgentCount: Int {
        agents.filter { $0.status == .working }.count
    }

    var pendingApprovalCount: Int {
        let agentApprovals = agents.filter { $0.status == .awaitingApproval }.count
        let relayApprovals = relayEvents.filter { $0.status == .awaitingApproval }.count
        let livePatchApprovals = pendingLiveOpsPatches.count
        return agentApprovals + relayApprovals + livePatchApprovals
    }

    var leadWorkingAgent: AIAgent? {
        agents.first(where: { $0.status == .working }) ?? agents.first
    }

    var partyMembersSummary: String {
        let humans = friends.filter(\.inParty).map { $0.name.split(separator: " ").first.map(String.init) ?? $0.name }
        let partyAgents = agents.filter(\.inParty).map(\.handle)
        let all = humans + partyAgents
        return all.isEmpty ? "Solo Session" : all.joined(separator: " · ")
    }

    /// Context key used to persist per-game/per-surface HUD opacity (Steam Overlay pattern).
    var activeHUDContextKey: String {
        if activeLiveSession.isConnectedLive, !activeLiveSession.gameId.isEmpty {
            return "game:\(activeLiveSession.gameId)"
        }
        return "surface:\(effectiveSurface.rawValue)"
    }

    var activeHUDOpacity: Double {
        hudPins.opacity(for: activeHUDContextKey)
    }

    func cycleActiveHUDOpacity() {
        let next = hudPins.cycleOpacity(for: activeHUDContextKey)
        persistHUDPinSettings()
        onHUDSettingsChanged?()
        postBanner("HUD opacity for \(effectiveSurface.shortName) → \(Int(round(next * 100)))%")
    }

    func persistHUDPinSettings() {
        if let data = try? JSONEncoder().encode(hudPins) {
            UserDefaults.standard.set(data, forKey: Self.hudPinsDefaultsKey)
        }
    }

    func frecencyScore(for commandID: String, now: TimeInterval = Date().timeIntervalSince1970) -> Double {
        commandFrecency[commandID]?.score(now: now) ?? 0
    }

    func recordCommandFrecency(id: String) {
        let now = Date().timeIntervalSince1970
        var entry = commandFrecency[id] ?? CommandFrecencyEntry(count: 0, lastUsedAt: now)
        entry.count += 1
        entry.lastUsedAt = now
        commandFrecency[id] = entry
        searchCoordinator.invalidateHomeSnapshot()
        if let data = try? JSONEncoder().encode(commandFrecency) {
            UserDefaults.standard.set(data, forKey: Self.frecencyDefaultsKey)
        }
    }

    func resetCommandFrecency(id: String) {
        commandFrecency.removeValue(forKey: id)
        searchCoordinator.invalidateHomeSnapshot()
        if let data = try? JSONEncoder().encode(commandFrecency) {
            UserDefaults.standard.set(data, forKey: Self.frecencyDefaultsKey)
        }
        postBanner("Reset ranking for command")
    }

    /// Top up to 5 frecency-ranked + pending-approval items surfaced before the user types.
    var frecentTopCommands: [ShiftCommand] {
        let all = cachedOrBuiltUnifiedCommands()
        let now = Date().timeIntervalSince1970
        let approvals = all.filter { $0.badge.contains("[!]") || $0.actionTag.hasPrefix("approve_") }
        let frecent = all
            .filter { cmd in !approvals.contains(where: { $0.id == cmd.id }) && (commandFrecency[cmd.id]?.count ?? 0) > 0 }
            .sorted { frecencyScore(for: $0.id, now: now) > frecencyScore(for: $1.id, now: now) }
        return Array((approvals + frecent).prefix(5))
    }

    var filteredCommands: [ShiftCommand] {
        let all = cachedOrBuiltUnifiedCommands()
        let trimmed = searchQuery.trimmingCharacters(in: .whitespacesAndNewlines)

        if trimmed.isEmpty {
            return searchCoordinator.homeSnapshot(
                revisionKey: cachedUnifiedCommandsKey,
                commands: all,
                topProvider: { frecentTopCommands }
            )
            // Library games show up once you search, or once you have used them.
            .filter { !["launch_catalog", "install_steam"].contains($0.actionTag) || commandFrecency[$0.id] != nil }
        }

        return searchCoordinator.search(
            query: trimmed,
            revisionKey: cachedUnifiedCommandsKey,
            commands: all,
            effectiveSurface: effectiveSurface,
            frecencyScore: { id, now in frecencyScore(for: id, now: now) }
        )
    }

    private func cachedOrBuiltUnifiedCommands() -> [ShiftCommand] {
        var hasher = Hasher()
        hasher.combine(effectiveSurface)
        hasher.combine(unrealRemoteControlOnline)
        hasher.combine(obsWebSocketOnline)
        hasher.combine(liveParamsVersion)
        hasher.combine(workflows.count)
        hasher.combine(agents.count)
        hasher.combine(pendingApprovalCount)
        hasher.combine(friends.count)
        hasher.combine(experiences.count)
        hasher.combine(steamLibraryItems.count)
        hasher.combine(steamLibrary?.fetchedAt)
        hasher.combine(catalogGames.count)
        hasher.combine(catalogUpdatedAt)
        hasher.combine(userExtensions.count)
        hasher.combine(integrations.count)
        let key = hasher.finalize()
        if key == cachedUnifiedCommandsKey && !cachedUnifiedCommands.isEmpty {
            return cachedUnifiedCommands
        }
        let built = buildUnifiedCommands()
        cachedUnifiedCommands = built
        cachedUnifiedCommandsKey = key
        return built
    }

    var selectedCommand: ShiftCommand? {
        let list = filteredCommands
        if let id = selectedCommandID, let match = list.first(where: { $0.id == id }) {
            return match
        }
        return list.first
    }

    func toggleAppearance() {
        setAppearance(appearance.nextTheme)
    }

    func setAppearance(_ theme: OverlayAppearance) {
        appearance = theme
        UserDefaults.standard.set(theme.rawValue, forKey: Self.themeDefaultsKey)
        onAppearanceChanged?()
        postBanner("Theme → \(theme.label)")
    }

    func loadSavedShortcut() -> HotKeyShortcut? {
        guard let data = UserDefaults.standard.data(forKey: Self.shortcutDefaultsKey),
              let saved = try? JSONDecoder().decode(HotKeyShortcut.self, from: data) else {
            return nil
        }
        return saved
    }

    @discardableResult
    func updateHotKey(_ shortcut: HotKeyShortcut) -> Bool {
        let accepted = onUpdateHotKey?(shortcut) ?? true
        guard accepted else {
            postBanner("Shortcut \(shortcut.displayString) is already taken")
            return false
        }
        activeShortcut = shortcut
        if let data = try? JSONEncoder().encode(shortcut) {
            UserDefaults.standard.set(data, forKey: Self.shortcutDefaultsKey)
        }
        postBanner("Overlay shortcut → \(shortcut.displayString)")
        return true
    }

    func selectFirstCommand() {
        selectedCommandID = filteredCommands.first?.id
    }

    func selectLastCommand() {
        selectedCommandID = filteredCommands.last?.id
    }

    func selectNextCommand() {
        let list = filteredCommands
        guard !list.isEmpty else { return }
        guard let current = selectedCommandID,
              let idx = list.firstIndex(where: { $0.id == current }) else {
            selectedCommandID = list.first?.id
            return
        }
        // Hard stop at bottom (cmdk/Raycast convention prevents overshoot when holding arrow keys)
        selectedCommandID = list[min(list.count - 1, idx + 1)].id
    }

    func selectPreviousCommand() {
        let list = filteredCommands
        guard !list.isEmpty else { return }
        guard let current = selectedCommandID,
              let idx = list.firstIndex(where: { $0.id == current }) else {
            selectedCommandID = list.first?.id
            return
        }
        // Hard stop at top
        selectedCommandID = list[max(0, idx - 1)].id
    }

    func executeSelectedCommand() {
        guard let cmd = selectedCommand else { return }
        execute(command: cmd)
    }

    func refreshSystemDiscovery(forceDiskScan: Bool = false) {
        syncActiveSurfaceSnapshot(triggerAutoWorkflow: false)

        let now = Date()
        let shouldScanDisk = forceDiskScan || now.timeIntervalSince(lastDiskDiscoveryAt) >= 60
        guard shouldScanDisk, !isScanningDisk else { return }

        isScanningDisk = true
        lastDiskDiscoveryAt = now

        let steam = steamScanner
        let unreal = unrealScanner
        let universal = universalScanner
        let external = externalService

        Task {
            let discovered = await Task.detached(priority: .utility) {
                let localSteam = steam.discoverInstalledGames()
                let localUE = unreal.discoverProjects()
                let localUniversal = universal.discoverAll()
                var appFlags: Set<String> = []
                if steam.isSteamInstalled() { appFlags.insert("steam") }
                if external.isAppInstalled(named: "Epic Games Launcher") { appFlags.insert("unreal") }
                if external.isAppInstalled(named: "Discord") { appFlags.insert("discord") }
                if external.isAppInstalled(named: "OBS") { appFlags.insert("obs") }
                if external.isAppInstalled(named: "Blender") { appFlags.insert("blender") }
                if external.isAppInstalled(named: "Unity Hub") || external.isAppInstalled(named: "Godot") {
                    appFlags.insert("unity_godot")
                }
                return (localSteam, localUE, localUniversal, appFlags)
            }.value

            self.installedAppFlags = discovered.3
            self.mergeDiscoveredExperiences(
                steam: discovered.0,
                unreal: discovered.1,
                universal: discovered.2
            )
            self.refreshIntegrationStatuses()
            self.recomputeRecommendations()
            self.rebuildContinuePlayingTargets()
            self.isScanningDisk = false
            self.refreshSteamLibraryIfOld()

            let ueOnline = await unreal.probeRemoteControlAPI()
            let obsOnline = await external.probeLocalTCPPort(4455)
            self.unrealRemoteControlOnline = ueOnline
            self.obsWebSocketOnline = obsOnline
            self.refreshIntegrationStatuses()
        }
    }

    /// O(1) app-focus update triggered by `didActivateApplicationNotification` (zero IPC list scan, zero disk stat).
    private func handleActivatedApp(_ app: NSRunningApplication?) {
        let previousSurface = activeSurface
        let classified = surfaceDetector.classify(app: app)
        guard frontmostAppName != classified.name || activeSurface != classified.surface else { return }

        frontmostAppName = classified.name
        activeSurface = classified.surface
        broadcastPartyPresence(activity: "In \(classified.name)")
        handleAutoSurfaceTriggerIfNeeded(previous: previousSurface, current: activeSurface)
    }

    private func syncActiveSurfaceSnapshot(triggerAutoWorkflow: Bool) {
        let previousSurface = activeSurface
        let snapshot = surfaceDetector.scan()
        let changed = (frontmostAppName != snapshot.frontmostAppName)
            || (activeSurface != snapshot.detectedSurface)
            || (runningSurfaces != snapshot.runningSurfaces)
        guard changed else { return }

        frontmostAppName = snapshot.frontmostAppName
        activeSurface = snapshot.detectedSurface
        runningSurfaces = snapshot.runningSurfaces
        refreshIntegrationStatuses()
        if triggerAutoWorkflow {
            handleAutoSurfaceTriggerIfNeeded(previous: previousSurface, current: activeSurface)
        }
    }

    private func startEventDrivenSurfaceTracking() {
        let nc = NSWorkspace.shared.notificationCenter
        let activateObs = nc.addObserver(
            forName: NSWorkspace.didActivateApplicationNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
            Task { @MainActor [weak self] in
                self?.handleActivatedApp(app)
            }
        }
        let launchObs = nc.addObserver(
            forName: NSWorkspace.didLaunchApplicationNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.syncActiveSurfaceSnapshot(triggerAutoWorkflow: false)
            }
        }
        let termObs = nc.addObserver(
            forName: NSWorkspace.didTerminateApplicationNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.syncActiveSurfaceSnapshot(triggerAutoWorkflow: false)
            }
        }
        workspaceObservers = [activateObs, launchObs, termObs]
    }

    func stopBackgroundServices() {
        tickerTask?.cancel()
        tickerTask = nil
        bannerClearTask?.cancel()
        bannerClearTask = nil
        let nc = NSWorkspace.shared.notificationCenter
        for observer in workspaceObservers {
            nc.removeObserver(observer)
        }
        workspaceObservers.removeAll()
    }

    func setSurfaceFocus(_ surface: SurfaceKind?) {
        manualSurfaceOverride = surface
        if let surface {
            postBanner("Context pinned to \(surface.displayName)")
        } else {
            postBanner("Auto-tracking active macOS app (\(frontmostAppName))")
        }
    }

    func toggleMic() {
        isMicMuted.toggle()
        if isVoiceRoomJoined {
            partyVoiceService.setMuted(isMicMuted)
        }
        postBanner(isMicMuted ? "Party mic muted" : "Party mic live")
    }

    func setHideDemoData(_ hide: Bool) {
        hideDemoData = hide
        UserDefaults.standard.set(hide, forKey: Self.hideDemoDefaultsKey)
        postBanner(hide ? "Clean Production Mode — sample friends hidden" : "Showing sample demo friends & agents")
    }

    func setLaunchAtLogin(_ enabled: Bool) {
        let ok = launchAtLoginService.setEnabled(enabled)
        launchAtLoginEnabled = launchAtLoginService.isEnabled
        if ok {
            postBanner(enabled ? "CAPSLOCK will launch automatically at login" : "Removed CAPSLOCK from Login Items")
        } else {
            postBanner("Login Item requires running from Applications/Capslock.app")
        }
    }

    func setCapsLockHardwareTrigger(_ enabled: Bool) {
        if enabled {
            let started = capsLockTrigger.start(promptForPermission: true)
            capsLockTriggerEnabled = started
            UserDefaults.standard.set(started, forKey: Self.capsLockTriggerDefaultsKey)
            if started {
                postBanner("Physical ⇪ Mode ON — Tap ⇪ Overlay · Hold ⇪ Voice · ⇧⇪ ALL CAPS")
            } else {
                postBanner("Grant CAPSLOCK Accessibility permission, then re-toggle Physical ⇪ Mode")
            }
        } else {
            capsLockTrigger.stop()
            capsLockTriggerEnabled = false
            UserDefaults.standard.set(false, forKey: Self.capsLockTriggerDefaultsKey)
            postBanner("Physical ⇪ Caps Lock Mode disabled (using \(activeShortcut.displayString))")
        }
    }

    private func setupHardwareAndCLIs() {
        capsLockTrigger.onTapToggleOverlay = { [weak self] in
            self?.onToggleOverlay?()
        }
        capsLockTrigger.onHoldVoiceStart = { [weak self] in
            guard let self, !self.isVoiceListening else { return }
            self.toggleVoiceListening()
        }
        capsLockTrigger.onHoldVoiceEnd = { [weak self] in
            guard let self, self.isVoiceListening else { return }
            self.toggleVoiceListening()
        }

        if UserDefaults.standard.bool(forKey: Self.capsLockTriggerDefaultsKey) {
            capsLockTriggerEnabled = capsLockTrigger.start(promptForPermission: false)
        }

        let runner = localAgentRunner
        Task {
            let found = await Task.detached(priority: .utility) {
                runner.detectInstalledCLIs()
            }.value
            self.installedAgentCLIs = found
        }
    }

    func toggleViewportShare() {
        isStreamingViewport.toggle()
        postBanner(isStreamingViewport ? "Streaming \(effectiveSurface.shortName) viewport to Party" : "Viewport stream paused")
    }

    func togglePin(_ keyPath: WritableKeyPath<HUDPinSettings, Bool>, label: String) {
        hudPins[keyPath: keyPath].toggle()
        onHUDSettingsChanged?()
        postBanner(hudPins[keyPath: keyPath] ? "Pinned \(label) to floating HUD" : "Unpinned \(label)")
    }

    func cyclePermission(for agentID: String) {
        guard let idx = agents.firstIndex(where: { $0.id == agentID }) else { return }
        agents[idx].permission = agents[idx].permission.nextScope
        postBanner("\(agents[idx].handle) scope → \(agents[idx].permission.shortLabel)")
    }

    func sendMeshRelay(fromAgentID: String, toAgentID: String, message: String) {
        let clean = message.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty,
              let fromAgent = agents.first(where: { $0.id == fromAgentID }),
              let toAgent = agents.first(where: { $0.id == toAgentID }) else {
            return
        }

        // Cross-owner relays targeting your local agents, or any agent set to PROPOSE [!], require human approval
        let isCrossOwner = fromAgent.ownerName != toAgent.ownerName
        let needsApproval = (isCrossOwner && !toAgent.isExternalFriendAgent) || toAgent.permission == .proposeApproval

        let event = AgentRelayEvent(
            id: UUID().uuidString,
            fromHandle: fromAgent.handle,
            fromVendor: fromAgent.vendor,
            toHandle: toAgent.handle,
            toVendor: toAgent.vendor,
            targetAgentID: toAgent.id,
            message: clean,
            surface: toAgent.surface,
            status: needsApproval ? .awaitingApproval : .delivered,
            timestampLabel: Self.nowTimeLabel(),
            isCrossOwner: isCrossOwner
        )
        relayEvents.insert(event, at: 0)

        let envelope = meshRelayService.makeEnvelope(
            from: fromAgent,
            to: toAgent,
            message: clean,
            surface: toAgent.surface,
            requiresApproval: needsApproval
        )
        Task {
            await meshRelayService.postToLocalBridgeIfRunning(envelope, port: daemonPort)
        }
        partyRelayService.sendRemoteAgentRelay(
            fromHandle: fromAgent.handle,
            toHandle: toAgent.handle,
            message: clean,
            surface: toAgent.surface.rawValue
        )

        if needsApproval {
            postBanner("[!] Approval queued: \(fromAgent.handle) → \(toAgent.handle)")
        } else {
            dispatchAgent(toAgent.id, task: "[\(fromAgent.handle)] \(clean)")
            postBanner("Relayed \(fromAgent.handle) → \(toAgent.handle)")
        }
    }

    func approveRelayEvent(_ eventID: String) {
        guard let idx = relayEvents.firstIndex(where: { $0.id == eventID }),
              relayEvents[idx].status == .awaitingApproval else { return }
        relayEvents[idx].status = .approved
        let event = relayEvents[idx]
        dispatchAgent(event.targetAgentID, task: "[\(event.fromHandle)] \(event.message)")
        postBanner("Approved relay \(event.fromHandle) → \(event.toHandle)")
    }

    func denyRelayEvent(_ eventID: String) {
        guard let idx = relayEvents.firstIndex(where: { $0.id == eventID }),
              relayEvents[idx].status == .awaitingApproval else { return }
        relayEvents[idx].status = .denied
        postBanner("Denied relay from \(relayEvents[idx].fromHandle)")
    }

    func copyRelayEnvelope(_ event: AgentRelayEvent) {
        guard let fromAgent = agents.first(where: { $0.handle == event.fromHandle }),
              let toAgent = agents.first(where: { $0.id == event.targetAgentID }) else {
            return
        }
        let envelope = meshRelayService.makeEnvelope(
            from: fromAgent,
            to: toAgent,
            message: event.message,
            surface: event.surface,
            requiresApproval: event.status == .awaitingApproval
        )
        _ = meshRelayService.copyEnvelopeJSON(envelope)
        postBanner("Copied A2A JSON envelope (\(event.fromHandle) → \(event.toHandle))")
    }

    func runMeshRecipe(_ recipeID: String) {
        switch recipeID {
        case "grok_claude_savi":
            sendMeshRelay(
                fromAgentID: "kai_grok",
                toAgentID: "claude_duet",
                message: "Live patch meta pulled: low-gravity grapple arena is trending; draft Spawn ruleset."
            )
            sendMeshRelay(
                fromAgentID: "claude_duet",
                toAgentID: "savi",
                message: "Apply drafted grapple physics & neon scoreboard mod to Tokyo Rain Loft."
            )
        case "gpt_gemini_ue":
            sendMeshRelay(
                fromAgentID: "maya_gpt",
                toAgentID: "lighting",
                message: "Proposes raising NeonAlley sodium lamp intensity +15% and thinning ground fog."
            )
        case "claude_vr_osc":
            sendMeshRelay(
                fromAgentID: "claude_duet",
                toAgentID: "vrcompanion",
                message: "Squad sync: Maya is live in BossArena, Kai ready for drop in 5m."
            )
            externalService.sendVRChatOSCChatbox("[CAPSLOCK Mesh · @you/claude] Squad sync ready")
        default:
            break
        }
    }

    func approveAgent(_ agentID: String) {
        guard let idx = agents.firstIndex(where: { $0.id == agentID }),
              agents[idx].status == .awaitingApproval else { return }
        agents[idx].status = .working
        agents[idx].progress = 0.16
        agents[idx].pendingActionTitle = nil
        wakeBackgroundTickerIfNeeded()
        postBanner("Approved \(agents[idx].handle)")
    }

    func dispatchAgent(_ agentID: String, task: String) {
        let clean = task.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty,
              let idx = agents.firstIndex(where: { $0.id == agentID }) else { return }
        agents[idx].status = .working
        agents[idx].progress = 0.08
        agents[idx].currentTask = clean
        wakeBackgroundTickerIfNeeded()

        if agents[idx].id == "savi" {
            spawnBridge.stageSaviPrompt(clean)
            postBanner("Dispatched \(agents[idx].handle) · prompt staged to clipboard")
        } else if agents[idx].surface == .unreal && unrealRemoteControlOnline {
            Task {
                _ = await unrealScanner.sendRemoteControlConsoleCommand("ke * \(clean)")
            }
            postBanner("Dispatched \(agents[idx].handle) over UE5 Remote Control :30010")
        } else if agents[idx].surface == .vr {
            externalService.sendVRChatOSCChatbox("[\(agents[idx].handle)] \(clean)")
            postBanner("Sent \(agents[idx].handle) whisper over VRChat OSC :9000")
        } else if let cli = installedAgentCLIs.first(where: { $0.vendor == agents[idx].vendor }) {
            let targetAgentID = agents[idx].id
            let targetHandle = agents[idx].handle
            let targetVendor = agents[idx].vendor
            let runner = localAgentRunner
            postBanner("Running real local `\(cli.binaryName)` for \(targetHandle)...")
            Task {
                if let result = await runner.runTask(vendor: targetVendor, prompt: clean) {
                    if let doneIdx = self.agents.firstIndex(where: { $0.id == targetAgentID }) {
                        self.agents[doneIdx].progress = 1.0
                        self.agents[doneIdx].status = .ready
                        self.agents[doneIdx].currentTask = "\(result.ok ? "✓" : "!") [\(result.binaryName)] \(result.summary)"
                    }
                    self.logTimeline(kind: .system, title: "\(targetHandle) (\(result.binaryName))", detail: result.summary)
                    self.postBanner("\(targetHandle) finished via `\(result.binaryName)`")
                }
            }
        } else {
            postBanner("Dispatched \(agents[idx].handle) (\(agents[idx].vendor.shortTag))")
        }
    }

    func toggleAgentParty(_ agentID: String) {
        guard let idx = agents.firstIndex(where: { $0.id == agentID }) else { return }
        agents[idx].inParty.toggle()
        postBanner(agents[idx].inParty
            ? "Connected \(agents[idx].handle) to Active Party Mesh"
            : "Disconnected \(agents[idx].handle) from Party Mesh")
    }

    func pullFriendToParty(_ friendID: String) {
        guard let idx = friends.firstIndex(where: { $0.id == friendID }) else { return }
        if !friends[idx].inParty {
            friends[idx].inParty = true
            postBanner("Pulled \(friends[idx].name) into Active Party")
        } else {
            let link = spawnBridge.copyMultiplayerPortalLink(worldSlug: "tokyo-rain-loft", squadCode: "SHIFT-94")
            postBanner("Copied instant portal link for \(friends[idx].name): \(link)")
        }
    }

    func joinFriend(_ friendID: String) {
        guard let friend = friends.first(where: { $0.id == friendID }) else { return }
        manualSurfaceOverride = friend.surface
        if let uri = friend.joinURI, uri.hasPrefix("steam://") || uri.hasPrefix("https://") || uri.hasPrefix("discord://") {
            _ = externalService.openURI(uri)
        }
        postBanner("Joining \(friend.name) in \(friend.surface.displayName)")
    }

    func launchExperience(_ exp: ExperienceItem) {
        manualSurfaceOverride = exp.surface
        if let path = exp.filePath, exp.surface == .unreal {
            _ = unrealScanner.openProject(at: path)
            postBanner("Opening Unreal project \(exp.title)")
        } else if let url = exp.launchURL {
            if !NSWorkspace.shared.open(url) {
                postBanner("Could not open \(exp.title). Is \(exp.sourceLabel) installed?")
            } else if exp.needsInstall {
                postBanner("Opening Steam to install \(exp.title)")
            } else {
                postBanner("Launching \(exp.title) (\(exp.sourceLabel))")
            }
        } else {
            postBanner("Switched active context → \(exp.title)")
        }
    }

    func runIntegrationQuickAction(_ spec: IntegrationSpec) {
        switch spec.quickActionKind {
        case "steam_friends":
            let opened = steamScanner.openSteamURL("steam://open/friends")
            postBanner(opened ? "Opened Steam Friends overlay" : "Steam app not detected — copied steam://open/friends")
        case "ue_remote_ping":
            Task {
                let alive = await unrealScanner.probeRemoteControlAPI()
                self.unrealRemoteControlOnline = alive
                self.refreshIntegrationStatuses()
                self.postBanner(alive
                    ? "Unreal Remote Control :30010 responded OK ✓"
                    : "UE5 Remote Control not listening on :30010")
            }
        case "spawn_portal":
            let link = spawnBridge.copyMultiplayerPortalLink(worldSlug: "neon-arcade-remix", squadCode: "SAVI-07")
            _ = spawnBridge.openWorld(slug: "")
            postBanner("Opened spawn.co & copied multiplayer link: \(link)")
        case "discord_voice":
            let opened = externalService.openURI("discord://")
            postBanner(opened ? "Focused Discord voice channel" : "Discord not installed locally")
        case "vrchat_osc":
            externalService.sendVRChatOSCChatbox("CAPSLOCK Mesh connected · Party online")
            postBanner("Sent real UDP OSC packet → 127.0.0.1:9000 (/chatbox/input)")
        case "obs_replay":
            triggerOBSReplaySave()
        case "mesh_open":
            selectedTab = .squad
            postBanner("Opened Squad & Agent Mesh")
        default:
            postBanner("Triggered \(spec.name): \(spec.quickActionTitle)")
        }
    }

    func execute(command: ShiftCommand) {
        recordCommandFrecency(id: command.id)
        showCommandActionPanel = false
        switch command.actionTag {
        case "ctx_skydive_numbers":
            selectedTab = .studio
            selectedStudioSubTab = .voiceSkydive
            scanSkydiveTargets(showOverlay: true)
        case "open_publish":
            searchQuery = ""
            selectedTab = .studio
            selectedStudioSubTab = .publish
        case "ctx_mesh_grok_claude":
            runMeshRecipe("grok_claude_savi")
            selectedTab = .squad
        case "ctx_mesh_gpt_ue":
            runMeshRecipe("gpt_gemini_ue")
            selectedTab = .squad
        case "ctx_ue_lumen":
            dispatchAgent("lighting", task: "Warming neon streetlamps & Lumen puddle bounce")
        case "ctx_ue_console_fps":
            Task {
                let ok = await unrealScanner.sendRemoteControlConsoleCommand("stat fps")
                self.postBanner(ok ? "Sent `stat fps` to UE5 Viewport via :30010" : "Queued `stat fps` (enable UE5 Remote Control :30010)")
            }
        case "ctx_spawn_portal":
            let link = spawnBridge.copyMultiplayerPortalLink(worldSlug: "tokyo-rain-loft", squadCode: "SHIFT-88")
            postBanner("Copied Spawn multiplayer portal link: \(link)")
        case "ctx_spawn_savi":
            dispatchAgent("savi", task: "Add grappling hooks & low-gravity rain arena mod")
        case "ctx_steam_friends":
            _ = steamScanner.openSteamURL("steam://open/friends")
            postBanner("Opened Steam Friends & Squads")
        case "ctx_vr_osc":
            runMeshRecipe("claude_vr_osc")
        case "ctx_obs_clip":
            dispatchAgent("clipsmith", task: "Saving 30s OBS replay buffer & cutting highlight")
        case "approve_agent":
            approveAgent(command.targetID)
        case "toggle_agent_party":
            toggleAgentParty(command.targetID)
        case "join_friend":
            joinFriend(command.targetID)
        case "launch_exp", "install_steam":
            if let exp = localExperience(withID: command.targetID) {
                launchExperience(exp)
            }
        case "launch_catalog":
            if let game = webEntry(withID: command.targetID) {
                launchPlayableWeb(game)
                recordGameLaunch(gameID: game.id, title: game.title, isWeb: true)
            }
        case "run_workflow":
            if let wf = workflows.first(where: { $0.id == command.targetID }) {
                runWorkflow(wf)
            }
        case "run_user_ext":
            for ext in userExtensions {
                if let cmd = ext.commands.first(where: { $0.id == command.targetID }) {
                    runUserExtensionCommand(cmd, extensionName: ext.name)
                    break
                }
            }
        case "launch_live_demo":
            launchLocalDemoGame()
            selectedTab = .play
            showLiveOpsDrawer = true
        case "propose_ai_hotfix":
            simulateAIDirectorProposal()
            selectedTab = .play
            showLiveOpsDrawer = true
        case "run_vision_ocr":
            selectedTab = .studio
            selectedStudioSubTab = .voiceSkydive
            runTier3VisionOCRScan(forceRefresh: true)
        case "tune_param":
            selectedTab = .play
            showLiveOpsDrawer = true
            postBanner("Live-Ops tuning drawer opened for \(command.targetID)")
        case "run_integration":
            if let spec = integrations.first(where: { $0.id == command.targetID }) {
                runIntegrationQuickAction(spec)
            }
        default:
            postBanner("Executed \(command.title)")
        }
    }

    func postBanner(_ message: String) {
        statusBanner = message
        bannerClearTask?.cancel()
        bannerClearTask = Task {
            try? await Task.sleep(for: .seconds(3.6))
            if !Task.isCancelled {
                self.statusBanner = nil
            }
        }
    }

    private func buildUnifiedCommands() -> [ShiftCommand] {
        var commands: [ShiftCommand] = []

        // Live-Ops & Async Multiplayer Quick Commands
        commands.append(ShiftCommand(
            id: "cmd-live-demo",
            title: "Launch Swingverse (Manhattan Multiplayer · Chrome App)",
            subtitle: "Play swingverse.app · Live Ghost Delta in HUD + real-time physics sliders",
            category: .contextAction,
            surface: .spawn,
            badge: "LIVE-OPS",
            shortcutHint: "⌘2",
            targetID: "live-demo",
            actionTag: "launch_live_demo"
        ))

        commands.append(ShiftCommand(
            id: "cmd-live-ai-hotfix",
            title: "AI Live-Ops Director: Propose Balance Patch ([!] Gate)",
            subtitle: "Simulates @you/claude spotting obstacle spike → Menubar approval → live push",
            category: .contextAction,
            surface: .spawn,
            badge: "DIRECTOR [!]",
            shortcutHint: nil,
            targetID: "live-hotfix",
            actionTag: "propose_ai_hotfix"
        ))

        commands.append(ShiftCommand(
            id: "cmd-publish-game",
            title: "Publish a browser game to itch.io",
            subtitle: "Checks the folder, shows what would change, and uploads after you agree",
            category: .contextAction,
            surface: effectiveSurface,
            badge: "PUBLISH",
            shortcutHint: nil,
            targetID: "publish",
            actionTag: "open_publish"
        ))

        // Top Voice / Skydive + Cross-Vendor Mesh Commands
        commands.append(ShiftCommand(
            id: "cmd-skydive-numbers",
            title: "Skydive: Show Screen Numbers (#1..N) + Voice Control",
            subtitle: "T1 AX live tree + on-device ANE STT (0 tokens, Glide-style)",
            category: .contextAction,
            surface: effectiveSurface,
            badge: "SKYDIVE T1",
            shortcutHint: "⌘V",
            targetID: "voice",
            actionTag: "ctx_skydive_numbers"
        ))

        commands.append(ShiftCommand(
            id: "cmd-vision-ocr",
            title: "Tier-3 Vision OCR Scan (Fullscreen Games & Spawn Canvas)",
            subtitle: "ScreenCaptureKit + Accelerate 8×6 tile-diff + ANE Vision OCR",
            category: .contextAction,
            surface: effectiveSurface,
            badge: "OCR T3",
            shortcutHint: nil,
            targetID: "ocr",
            actionTag: "run_vision_ocr"
        ))

        // Live Tunable Parameters (searchable via Type-Anywhere, tunable inline in Inspector!)
        for param in activeLiveSession.tunables {
            let valStr = String(format: param.step >= 1 ? "%.0f" : "%.2f", param.value)
            commands.append(ShiftCommand(
                id: "tune-\(param.key)",
                title: "Live Tune: \(param.label) = \(valStr)\(param.unit ?? "")",
                subtitle: "\(activeLiveSession.title) · Adjust inline slider or say \"set \(param.key) to ...\"",
                category: .contextAction,
                surface: .spawn,
                badge: "SLIDER",
                shortcutHint: nil,
                targetID: param.key,
                actionTag: "tune_param"
            ))
        }

        // Composable Workflows ("Shifts")
        for wf in workflows {
            commands.append(ShiftCommand(
                id: "wf-\(wf.id)",
                title: "Shift: \(wf.name)",
                subtitle: "\(wf.subtitle) · Say \"\(wf.voiceTrigger)\"",
                category: .contextAction,
                surface: SurfaceKind(rawValue: wf.autoTriggerSurface ?? "") ?? .desktop,
                badge: "WORKFLOW",
                shortcutHint: nil,
                targetID: wf.id,
                actionTag: "run_workflow"
            ))
        }

        commands.append(ShiftCommand(
            id: "cmd-mesh-grok-claude",
            title: "Relay @kai/grok → @you/claude → @you/savi",
            subtitle: "Cross-vendor mesh: live meta → Spawn mod spec → stage deploy",
            category: .contextAction,
            surface: .spawn,
            badge: "MESH A2A",
            shortcutHint: "⏎",
            targetID: "savi",
            actionTag: "ctx_mesh_grok_claude"
        ))

        commands.append(ShiftCommand(
            id: "cmd-mesh-gpt-ue",
            title: "Relay @maya/gpt → @you/gemini-ue (Approval Gate)",
            subtitle: "Friend's ChatGPT proposes UE5 lighting tweak → Menubar [!] approve",
            category: .contextAction,
            surface: .unreal,
            badge: "CROSS-OWNER",
            shortcutHint: "⌘2",
            targetID: "lighting",
            actionTag: "ctx_mesh_gpt_ue"
        ))

        // Surface-specific actions
        switch effectiveSurface {
        case .unreal:
            commands.append(ShiftCommand(
                id: "cmd-ue-fps",
                title: "Toggle UE5 Viewport `stat fps` via Remote Control",
                subtitle: "HTTP PUT → 127.0.0.1:30010/remote/object/call",
                category: .contextAction,
                surface: .unreal,
                badge: unrealRemoteControlOnline ? "LIVE :30010" : "RPC",
                shortcutHint: "⌘1",
                targetID: "unreal",
                actionTag: "ctx_ue_console_fps"
            ))
        case .steam:
            commands.append(ShiftCommand(
                id: "cmd-steam-friends",
                title: "Open Steam Squads & Invite Active Party",
                subtitle: "Deep link steam://open/friends + sync Discord voice",
                category: .contextAction,
                surface: .steam,
                badge: "STEAM",
                shortcutHint: "⌘1",
                targetID: "steam",
                actionTag: "ctx_steam_friends"
            ))
        case .vr:
            commands.append(ShiftCommand(
                id: "cmd-vr-osc",
                title: "Relay @you/claude → VRChat OSC Chatbox",
                subtitle: "UDP 127.0.0.1:9000 · /chatbox/input",
                category: .contextAction,
                surface: .vr,
                badge: "OSC",
                shortcutHint: "⌘1",
                targetID: "vrcompanion",
                actionTag: "ctx_vr_osc"
            ))
        default:
            commands.append(ShiftCommand(
                id: "cmd-spawn-portal",
                title: "Copy Instant Spawn Multiplayer Portal Link",
                subtitle: "One-click browser/iOS drop-in link for Steam & Discord squad",
                category: .contextAction,
                surface: .spawn,
                badge: "SPAWN",
                shortcutHint: "⌘C",
                targetID: "spawn",
                actionTag: "ctx_spawn_portal"
            ))
        }

        for agent in agents {
            let isApproval = agent.status == .awaitingApproval
            commands.append(ShiftCommand(
                id: "agent-\(agent.id)",
                title: isApproval ? "Approve \(agent.handle): \(agent.pendingActionTitle ?? "Action")" : "\(agent.handle) · \(agent.vendor.productLabel)",
                subtitle: "\(agent.currentTask) · Scope: \(agent.permission.shortLabel)",
                category: .agent,
                surface: agent.surface,
                badge: isApproval ? "APPROVE" : agent.vendor.shortTag,
                shortcutHint: isApproval ? "⌘⏎" : nil,
                targetID: agent.id,
                actionTag: isApproval ? "approve_agent" : "toggle_agent_party"
            ))
        }

        for friend in friends {
            commands.append(ShiftCommand(
                id: "friend-\(friend.id)",
                title: "\(friend.name) · \(friend.surface.shortName)",
                subtitle: friend.activity,
                category: .friend,
                surface: friend.surface,
                badge: friend.inParty ? "IN PARTY" : "JOIN",
                shortcutHint: nil,
                targetID: friend.id,
                actionTag: "join_friend"
            ))
        }

        for exp in experiences + steamLibraryItems {
            commands.append(ShiftCommand(
                id: "exp-\(exp.id)",
                title: exp.title,
                subtitle: exp.subtitle,
                category: .experience,
                surface: exp.surface,
                badge: exp.isLocalDiscovery ? "LOCAL" : exp.badge.uppercased(),
                shortcutHint: nil,
                targetID: exp.id,
                actionTag: exp.needsInstall ? "install_steam" : "launch_exp"
            ))
        }

        for game in catalogGames {
            commands.append(ShiftCommand(
                id: "cat-\(game.id)",
                title: game.title,
                subtitle: game.subtitle,
                category: .experience,
                surface: .spawn,
                badge: game.genre.uppercased(),
                shortcutHint: nil,
                targetID: game.id,
                actionTag: "launch_catalog"
            ))
        }

        // Drop-In User Extensions (~/.config/shift/extensions/)
        for ext in userExtensions {
            let surf = SurfaceKind(rawValue: ext.surface) ?? .desktop
            for extCmd in ext.commands {
                commands.append(ShiftCommand(
                    id: "uext-\(ext.id)-\(extCmd.id)",
                    title: "\(ext.name): \(extCmd.title)",
                    subtitle: extCmd.subtitle,
                    category: .integration,
                    surface: surf,
                    badge: "EXT",
                    shortcutHint: nil,
                    targetID: extCmd.id,
                    actionTag: "run_user_ext"
                ))
            }
        }

        for spec in integrations {
            commands.append(ShiftCommand(
                id: "int-\(spec.id)",
                title: "\(spec.name): \(spec.quickActionTitle)",
                subtitle: "\(spec.protocolDescription) · \(spec.endpointOrScheme)",
                category: .integration,
                surface: spec.surface,
                badge: spec.status.label.uppercased(),
                shortcutHint: nil,
                targetID: spec.id,
                actionTag: "run_integration"
            ))
        }

        return commands
    }

    private func seedInitialData() {
        friends = [
            FriendPresence(
                id: "maya",
                name: "Maya Lin",
                initials: "ML",
                surface: .unreal,
                activity: "BossArena.umap · Multi-User + @maya/gpt in Mesh",
                joinURI: nil,
                inParty: true,
                isSpeaking: true,
                tintHex: "blue"
            ),
            FriendPresence(
                id: "kai",
                name: "Kai Sato",
                initials: "KS",
                surface: .steam,
                activity: "Helldivers 2 · Orbital Squad + @kai/grok active",
                joinURI: "steam://open/friends",
                inParty: true,
                isSpeaking: false,
                tintHex: "orange"
            ),
            FriendPresence(
                id: "sora",
                name: "Sora Vega",
                initials: "SV",
                surface: .spawn,
                activity: "Tokyo Rain Loft · Co-modding with @sora/muse",
                joinURI: "https://spawn.co",
                inParty: false,
                isSpeaking: false,
                tintHex: "purple"
            ),
            FriendPresence(
                id: "devon",
                name: "Devon Park",
                initials: "DP",
                surface: .vr,
                activity: "VRChat · Neon Rooftop Lounge (Quest 3)",
                joinURI: nil,
                inParty: false,
                isSpeaking: false,
                tintHex: "teal"
            )
        ]

        agents = [
            // YOUR ACCOUNTS (Multi-Vendor)
            AIAgent(
                id: "claude_duet",
                handle: "@you/claude",
                name: "Claude Duet",
                ownerName: "You",
                isExternalFriendAgent: false,
                vendor: .claude,
                role: "Architecture & Mod Code",
                surface: .spawn,
                protocolTag: "MCP · A2A",
                permission: .actAutonomous,
                status: .ready,
                progress: 1.0,
                currentTask: "Connected to Party Mesh · ready to relay specs to Savi & UE5",
                pendingActionTitle: nil,
                inParty: true,
                endpoint: "a2a://you/claude-duet"
            ),
            AIAgent(
                id: "lighting",
                handle: "@you/gemini-ue",
                name: "LightingAgent",
                ownerName: "You",
                isExternalFriendAgent: false,
                vendor: .gemini,
                role: "UE5 Lookdev & Lumen",
                surface: .unreal,
                protocolTag: "UE5 Remote Control :30010",
                permission: .proposeApproval,
                status: .working,
                progress: 0.72,
                currentTask: "Baking wet-asphalt Lumen reflection probes",
                pendingActionTitle: nil,
                inParty: true,
                endpoint: "http://127.0.0.1:30010/remote/object/call"
            ),
            AIAgent(
                id: "savi",
                handle: "@you/savi",
                name: "Savi",
                ownerName: "You",
                isExternalFriendAgent: false,
                vendor: .spawnSavi,
                role: "Spawn World Builder",
                surface: .spawn,
                protocolTag: "Spawn AI Bridge",
                permission: .proposeApproval,
                status: .awaitingApproval,
                progress: 1.0,
                currentTask: "Generated 3 rain-slicked arcade prefabs & synced netcode",
                pendingActionTitle: "Publish to Tokyo Rain Loft",
                inParty: true,
                endpoint: "https://spawn.co"
            ),
            AIAgent(
                id: "vrcompanion",
                handle: "@you/spatial",
                name: "SpatialGuide",
                ownerName: "You",
                isExternalFriendAgent: false,
                vendor: .localMCP,
                role: "VRChat / VisionOS OSC",
                surface: .vr,
                protocolTag: "OSC UDP :9000",
                permission: .speakInParty,
                status: .inWorld,
                progress: 1.0,
                currentTask: "Bridging Party Mesh whispers → VRChat /chatbox/input",
                pendingActionTitle: nil,
                inParty: false,
                endpoint: "osc://127.0.0.1:9000/chatbox/input"
            ),
            AIAgent(
                id: "clipsmith",
                handle: "@you/clipsmith",
                name: "ClipSmith",
                ownerName: "You",
                isExternalFriendAgent: false,
                vendor: .localMCP,
                role: "OBS Replay & Highlights",
                surface: .obs,
                protocolTag: "OBS WebSocket :4455",
                permission: .actAutonomous,
                status: .working,
                progress: 0.44,
                currentTask: "Indexing 60fps replay buffer across Steam & Spawn",
                pendingActionTitle: nil,
                inParty: false,
                endpoint: "ws://127.0.0.1:4455"
            ),

            // FRIENDS' FEDERATED AGENTS (Cross-Vendor)
            AIAgent(
                id: "maya_gpt",
                handle: "@maya/gpt",
                name: "Maya's Dots",
                ownerName: "Maya Lin",
                isExternalFriendAgent: true,
                vendor: .chatgpt,
                role: "Level Design Co-Pilot",
                surface: .unreal,
                protocolTag: "A2A Federated",
                permission: .proposeApproval,
                status: .inWorld,
                progress: 1.0,
                currentTask: "Reviewing BossArena sightlines · proposes edits to @you/gemini-ue",
                pendingActionTitle: nil,
                inParty: true,
                endpoint: "a2a://maya.shift.mesh/chatgpt-dots"
            ),
            AIAgent(
                id: "kai_grok",
                handle: "@kai/grok",
                name: "Kai's Grok Bot",
                ownerName: "Kai Sato",
                isExternalFriendAgent: true,
                vendor: .grok,
                role: "Live Patch & Meta Scout",
                surface: .steam,
                protocolTag: "A2A Stream",
                permission: .speakInParty,
                status: .ready,
                progress: 1.0,
                currentTask: "Monitoring live patch notes & streaming loadout intel to Mesh",
                pendingActionTitle: nil,
                inParty: true,
                endpoint: "a2a://kai.shift.mesh/grok-bot"
            ),
            AIAgent(
                id: "sora_muse",
                handle: "@sora/muse",
                name: "Sora's Muse",
                ownerName: "Sora Vega",
                isExternalFriendAgent: true,
                vendor: .muse,
                role: "Audio & World Vibe",
                surface: .spawn,
                protocolTag: "Muse A2A",
                permission: .readContext,
                status: .ready,
                progress: 1.0,
                currentTask: "Syncing rain ambient stems for Tokyo Rain Loft",
                pendingActionTitle: nil,
                inParty: false,
                endpoint: "a2a://sora.shift.mesh/muse"
            )
        ]

        relayEvents = [
            AgentRelayEvent(
                id: "rel-1",
                fromHandle: "@maya/gpt",
                fromVendor: .chatgpt,
                toHandle: "@you/gemini-ue",
                toVendor: .gemini,
                targetAgentID: "lighting",
                message: "Proposes warming NeonAlley sodium key lights +15% and dropping exponential fog to 0.018.",
                surface: .unreal,
                status: .awaitingApproval,
                timestampLabel: "19:28",
                isCrossOwner: true
            ),
            AgentRelayEvent(
                id: "rel-2",
                fromHandle: "@kai/grok",
                fromVendor: .grok,
                toHandle: "@you/claude",
                toVendor: .claude,
                targetAgentID: "claude_duet",
                message: "Synced Helldivers 2 balance hotfix + recommended orbital loadout into Party context.",
                surface: .steam,
                status: .delivered,
                timestampLabel: "19:24",
                isCrossOwner: true
            ),
            AgentRelayEvent(
                id: "rel-3",
                fromHandle: "@you/claude",
                fromVendor: .claude,
                toHandle: "@you/savi",
                toVendor: .spawnSavi,
                targetAgentID: "savi",
                message: "Handed off 3 rain-slicked arcade cabinet prefabs with synchronized multiplayer state.",
                surface: .spawn,
                status: .approved,
                timestampLabel: "19:19",
                isCrossOwner: false
            )
        ]

        experiences = [
            ExperienceItem(
                id: "web-shift-demo",
                title: "Neon Dash · CAPSLOCK Live Demo",
                subtitle: "Local Canvas · capslock-live.js · Daily Seed #\(Self.todayDailySeed())",
                surface: .spawn,
                badge: "Live-Ops Demo",
                launchURL: localDemoGameURL,
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 3
            ),
            ExperienceItem(
                id: "web-clay-now",
                title: "Clay · WebGPU Remix Toybox",
                subtitle: "clay.now · Live sliders, multiplayer rooms & visual MCP playtesting",
                surface: .spawn,
                badge: "Playable Web",
                launchURL: URL(string: "https://clay.now"),
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 2
            ),
            ExperienceItem(
                id: "web-spawn-loft",
                title: "Spawn · Tokyo Rain Loft",
                subtitle: "spawn.co · Multiplayer worlds + Savi + WGSL shaders",
                surface: .spawn,
                badge: "Live World",
                launchURL: URL(string: "https://spawn.co"),
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 2
            ),
            ExperienceItem(
                id: "web-opengame",
                title: "OpenGame · Arcade & Studio",
                subtitle: "opengame.io · @opengamehq/sdk + Game UI DB MCP",
                surface: .spawn,
                badge: "Playable Web",
                launchURL: URL(string: "https://opengame.io"),
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 1
            ),
            ExperienceItem(
                id: "web-astrocade",
                title: "Astrocade · AI Arcade Feed",
                subtitle: "astrocade.com · Consumer swipeable games + Astrocade MCP",
                surface: .spawn,
                badge: "Playable Web",
                launchURL: URL(string: "https://astrocade.com"),
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 1
            ),
            ExperienceItem(
                id: "web-remix-gg",
                title: "Remix · Instant Web Games",
                subtitle: "remix.gg · @remix-gg/sdk multiplayer challenges",
                surface: .spawn,
                badge: "Playable Web",
                launchURL: URL(string: "https://remix.gg"),
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 1
            ),
            ExperienceItem(
                id: "sample-ue-neon",
                title: "NeonAlley_UE5",
                subtitle: "Unreal Engine 5.5 · Multi-User Ready · Lumen HW RT",
                surface: .unreal,
                badge: "UE5 Project",
                launchURL: nil,
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 1,
                artworkName: "ue5_neonalley",
                remoteImageURL: nil
            ),
            ExperienceItem(
                id: "sample-steam-hd2",
                title: "Helldivers 2",
                subtitle: "Steam · Squad 3/4 · Voice Linked",
                surface: .steam,
                badge: "Squad Live",
                launchURL: URL(string: "steam://rungameid/553850"),
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 1,
                artworkName: "steam_helldivers",
                remoteImageURL: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/553850/header.jpg"
            ),
            ExperienceItem(
                id: "sample-steam-hades2",
                title: "Hades II",
                subtitle: "Steam · Quick 20m Run · Controller Ready",
                surface: .steam,
                badge: "Steam",
                launchURL: URL(string: "steam://rungameid/1145350"),
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 0,
                remoteImageURL: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1145350/header.jpg"
            ),
            ExperienceItem(
                id: "sample-steam-balatro",
                title: "Balatro",
                subtitle: "Steam · Daily Seed Roguelike · 5m Break",
                surface: .steam,
                badge: "Steam",
                launchURL: URL(string: "steam://rungameid/2379780"),
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 2,
                remoteImageURL: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2379780/header.jpg"
            ),
            ExperienceItem(
                id: "sample-steam-elden",
                title: "ELDEN RING",
                subtitle: "Steam · Co-op Bosses · High-Skill",
                surface: .steam,
                badge: "Steam",
                launchURL: URL(string: "steam://rungameid/1245620"),
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 1,
                remoteImageURL: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg"
            ),
            ExperienceItem(
                id: "sample-vr-rooftop",
                title: "VRChat · Neon Rooftop",
                subtitle: "VR / Spatial · OSC Companion Enabled",
                surface: .vr,
                badge: "OSC Live",
                launchURL: URL(string: "steam://rungameid/438100"),
                filePath: nil,
                isLocalDiscovery: false,
                friendCount: 1,
                remoteImageURL: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/438100/header.jpg"
            )
        ]

        integrations = [
            IntegrationSpec(
                id: "shift_mesh",
                name: "CAPSLOCK Agent Mesh (A2A + MCP)",
                category: "Cross-Vendor Agent Network",
                surface: .spawn,
                protocolDescription: "Agent-agnostic relay: Claude ↔ GPT ↔ Grok ↔ Gemini ↔ Savi ↔ Muse",
                endpointOrScheme: "shift.mesh.a2a/v1 · 127.0.0.1:\(daemonPort)",
                status: .connected,
                flows: [
                    "Connect your own multi-vendor accounts in one shared Party context",
                    "Federate friends' & teammates' agents with per-agent permission scopes",
                    "Gate cross-owner mutations behind 1-click Menubar [!] approval cards"
                ],
                quickActionTitle: "Open Mesh Relay",
                quickActionKind: "mesh_open"
            ),
            IntegrationSpec(
                id: "steam",
                name: "Steam",
                category: "Games & Friends",
                surface: .steam,
                protocolDescription: "Local ACF library scanner + steam:// URI + Steamworks",
                endpointOrScheme: "steam://rungameid/<id>",
                status: .available,
                flows: [
                    "Auto-index installed local Steam games via appmanifest_*.acf",
                    "1-keystroke launch & join friend lobbies via steam:// links",
                    "Surface shader pre-cache & download progress in Menubar"
                ],
                quickActionTitle: "Open Steam Friends",
                quickActionKind: "steam_friends"
            ),
            IntegrationSpec(
                id: "unreal",
                name: "Unreal Engine 5",
                category: "3D Engine",
                surface: .unreal,
                protocolDescription: "Remote Control HTTP/WS API + .uproject Scanner + Concert",
                endpointOrScheme: "http://127.0.0.1:30010/remote/object/call",
                status: .available,
                flows: [
                    "Discover local .uproject workspaces automatically",
                    "Let AI agents inspect/modify Actors, Lumen lights & Blueprints over :30010",
                    "Invite friends into Multi-User Editing (Concert) & monitor shader compiles"
                ],
                quickActionTitle: "Ping Remote Control :30010",
                quickActionKind: "ue_remote_ping"
            ),
            IntegrationSpec(
                id: "spawn",
                name: "Spawn (spawn.co)",
                category: "AI Multiplayer Worlds",
                surface: .spawn,
                protocolDescription: "Instant World Portals + Savi AI Prompt Handoff",
                endpointOrScheme: "https://spawn.co",
                status: .connected,
                flows: [
                    "1-click multiplayer world portals for browser, iOS & Android",
                    "Dispatch vibe-coding & live mod instructions straight to Savi",
                    "Pull Steam or Discord squad members into a shared Spawn sandbox"
                ],
                quickActionTitle: "Open & Copy Portal Link",
                quickActionKind: "spawn_portal"
            ),
            IntegrationSpec(
                id: "discord",
                name: "Discord",
                category: "Voice & Presence",
                surface: .discord,
                protocolDescription: "Local RPC IPC Socket + discord:// Deep Links",
                endpointOrScheme: "discord-ipc-0 / discord://",
                status: .available,
                flows: [
                    "Unified Party Voice mute/deafen & speaking waveforms in Pinned HUD",
                    "Sync Rich Presence automatically when switching UE5 ↔ Spawn ↔ Steam",
                    "Drop one-click invite links into active voice text channels"
                ],
                quickActionTitle: "Focus Discord Voice",
                quickActionKind: "discord_voice"
            ),
            IntegrationSpec(
                id: "vrchat_spatial",
                name: "VRChat · VisionOS · Quest",
                category: "VR & Spatial",
                surface: .vr,
                protocolDescription: "OSC over UDP (:9000/:9001) + ADB Wireless + RealityKit",
                endpointOrScheme: "udp://127.0.0.1:9000",
                status: .connected,
                flows: [
                    "Whisper AI agent replies directly into VRChat Chatbox via OSC",
                    "Drive avatar parameters & spatial HUD notifications hands-free",
                    "Quick-deploy Quest APKs or push USDZ previews to Vision Pro"
                ],
                quickActionTitle: "Send Test OSC Packet",
                quickActionKind: "vrchat_osc"
            ),
            IntegrationSpec(
                id: "obs",
                name: "OBS Studio",
                category: "Capture & Streaming",
                surface: .obs,
                protocolDescription: "OBS WebSocket v5 (JSON-RPC)",
                endpointOrScheme: "ws://127.0.0.1:4455",
                status: .available,
                flows: [
                    "Save Replay Buffer from any game/engine with ⌘R",
                    "Auto-route saved clips to ClipSmith AI for captions & highlights",
                    "Auto-switch OBS scenes when hopping between Steam, UE5 & Spawn"
                ],
                quickActionTitle: "Probe OBS WebSocket :4455",
                quickActionKind: "obs_replay"
            ),
            IntegrationSpec(
                id: "blender",
                name: "Blender",
                category: "3D & Assets",
                surface: .blender,
                protocolDescription: "Blender MCP / Local Python Socket",
                endpointOrScheme: "tcp://127.0.0.1:9876",
                status: .available,
                flows: [
                    "One-click export selected mesh → Unreal Engine or Spawn world",
                    "Dispatch 3D asset agents to generate LODs, UVs & PBR materials"
                ],
                quickActionTitle: "Sync Asset Bridge",
                quickActionKind: "blender_sync"
            ),
            IntegrationSpec(
                id: "unity_godot",
                name: "Unity · Godot · Roblox Studio",
                category: "Engines & UGC",
                surface: .unity,
                protocolDescription: "CLI Launchers + Editor IPC + roblox-studio://",
                endpointOrScheme: "unityhub:// · godot --editor",
                status: .available,
                flows: [
                    "Unified project switcher alongside Unreal & Spawn worlds",
                    "Attach coding/shader AI agents to the active editor workspace"
                ],
                quickActionTitle: "Scan Local Engine Projects",
                quickActionKind: "engine_scan"
            ),
            IntegrationSpec(
                id: "parsec_moonlight",
                name: "Parsec · Moonlight / Sunshine",
                category: "Co-Play & Remote GPU",
                surface: .steam,
                protocolDescription: "Remote Arcade Links + Wake-on-LAN / Sunshine API",
                endpointOrScheme: "parsec:// · https://localhost:47990",
                status: .available,
                flows: [
                    "Stream a Windows PC GPU running UE5/SteamVR directly into your Mac overlay",
                    "Spin up instant couch co-op links for friends in your Active Party"
                ],
                quickActionTitle: "Check Remote Rig",
                quickActionKind: "parsec_check"
            )
        ]
    }

    private func mergeDiscoveredExperiences(steam: [ExperienceItem], unreal: [ExperienceItem], universal: [ExperienceItem]) {
        let nonLocal = experiences.filter { !$0.isLocalDiscovery }
        experiences = unreal + steam + universal + nonLocal
        rebuildSteamLibraryItems()
    }

    private func refreshIntegrationStatuses() {
        for idx in integrations.indices {
            switch integrations[idx].id {
            case "steam":
                if runningSurfaces.contains(.steam) {
                    integrations[idx].status = .connected
                } else if installedAppFlags.contains("steam") {
                    integrations[idx].status = .detected
                } else {
                    integrations[idx].status = .available
                }
            case "unreal":
                if unrealRemoteControlOnline || runningSurfaces.contains(.unreal) {
                    integrations[idx].status = .connected
                } else if installedAppFlags.contains("unreal") {
                    integrations[idx].status = .detected
                } else {
                    integrations[idx].status = .available
                }
            case "discord":
                if runningSurfaces.contains(.discord) {
                    integrations[idx].status = .connected
                } else if installedAppFlags.contains("discord") {
                    integrations[idx].status = .detected
                } else {
                    integrations[idx].status = .available
                }
            case "obs":
                if obsWebSocketOnline || runningSurfaces.contains(.obs) {
                    integrations[idx].status = .connected
                } else if installedAppFlags.contains("obs") {
                    integrations[idx].status = .detected
                } else {
                    integrations[idx].status = .available
                }
            case "blender":
                if runningSurfaces.contains(.blender) {
                    integrations[idx].status = .connected
                } else if installedAppFlags.contains("blender") {
                    integrations[idx].status = .detected
                } else {
                    integrations[idx].status = .available
                }
            case "unity_godot":
                if runningSurfaces.contains(.unity) || runningSurfaces.contains(.godot) {
                    integrations[idx].status = .connected
                } else if installedAppFlags.contains("unity_godot") {
                    integrations[idx].status = .detected
                } else {
                    integrations[idx].status = .available
                }
            default:
                break
            }
        }
    }

    private func wakeBackgroundTickerIfNeeded() {
        guard tickerIsIdleSleeping else { return }
        startBackgroundTickers()
    }

    private func startBackgroundTickers() {
        tickerTask?.cancel()
        tickerIsIdleSleeping = false
        tickerTask = Task {
            var secondsSinceMaintenance = 0
            while !Task.isCancelled {
                if activeWorkingAgentCount > 0 {
                    tickerIsIdleSleeping = false
                    try? await Task.sleep(for: .seconds(1))
                    guard !Task.isCancelled else { break }
                    secondsSinceMaintenance += 1

                    for idx in agents.indices where agents[idx].status == .working {
                        agents[idx].progress += (idx % 2 == 0 ? 0.015 : 0.022)
                        if agents[idx].progress >= 1.0 {
                            agents[idx].progress = 1.0
                            agents[idx].status = .ready
                            let done = agents[idx].currentTask
                            agents[idx].currentTask = "Done: \(done)"
                            postBanner("\(agents[idx].handle) finished")
                        }
                    }
                } else {
                    tickerIsIdleSleeping = true
                    try? await Task.sleep(for: .seconds(15))
                    guard !Task.isCancelled else { break }
                    tickerIsIdleSleeping = false
                    secondsSinceMaintenance += 15
                }

                if secondsSinceMaintenance >= 15 {
                    secondsSinceMaintenance = 0
                    if !runningGameIDs.isEmpty || isOverlayVisible {
                        tickPlaytimeTracking()
                    }
                    if isOverlayVisible || hudPins.autoMode {
                        refreshNowPlayingMusic()
                    }
                }
            }
        }
    }

    private static let hourMinuteFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm"
        return formatter
    }()

    private static func nowTimeLabel() -> String {
        hourMinuteFormatter.string(from: Date())
    }
}
