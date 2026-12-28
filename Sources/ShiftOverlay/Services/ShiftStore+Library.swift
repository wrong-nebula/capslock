import AppKit
import Foundation
import UniformTypeIdentifiers

extension ShiftStore {
    private static let webAppModeDefaultsKey = "dev.shift.overlay.webAppMode"
    private static let preferredBrowserDefaultsKey = "dev.shift.overlay.preferredBrowser"
    private static let preferredChromeProfileDefaultsKey = "dev.shift.overlay.chromeProfile"

    func setupLibraryStats() {
        libraryStats = libraryStatsService.load()

        // Load Chrome App Mode preferences & detect installed Chromium browsers + profiles
        if UserDefaults.standard.object(forKey: Self.webAppModeDefaultsKey) != nil {
            webAppModeEnabled = UserDefaults.standard.bool(forKey: Self.webAppModeDefaultsKey)
        }
        if let savedBrowser = UserDefaults.standard.string(forKey: Self.preferredBrowserDefaultsKey), !savedBrowser.isEmpty {
            preferredBrowserID = savedBrowser
        }
        if let savedProfile = UserDefaults.standard.string(forKey: Self.preferredChromeProfileDefaultsKey), !savedProfile.isEmpty {
            preferredChromeProfile = savedProfile
        }

        availableBrowsers = []
        availableChromeProfiles = [WebBrowserLauncherService.ChromeProfile(id: "Default", displayName: "Default")]

        let launcher = browserLauncher
        Task {
            let detected = await Task.detached(priority: .utility) {
                (launcher.detectChromiumBrowsers(), launcher.detectChromeProfiles())
            }.value
            self.availableBrowsers = detected.0
            self.availableChromeProfiles = detected.1
            if !self.availableBrowsers.isEmpty && !self.availableBrowsers.contains(where: { $0.id == self.preferredBrowserID }) {
                self.preferredBrowserID = self.availableBrowsers[0].id
            }
            if !self.availableChromeProfiles.contains(where: { $0.id == self.preferredChromeProfile }),
               let firstProfile = self.availableChromeProfiles.first {
                self.preferredChromeProfile = firstProfile.id
            }
        }

        // Start Real Playtime & Live Running App Tracker
        playtimeTracker.onPlaytimeDelta = { [weak self] gameID, deltaMinutes in
            guard let self else { return }
            var entry = self.stats(for: gameID)
            entry.playMinutes += deltaMinutes
            entry.lastPlayedAt = Date()
            self.libraryStats[gameID] = entry
            self.libraryStatsService.save(self.libraryStats)
            self.rebuildContinuePlayingTargets()
        }
        playtimeTracker.onRunningGamesChanged = { [weak self] running in
            self?.runningGameIDs = running
            self?.rebuildContinuePlayingTargets()
        }
        playtimeTracker.onWebSessionClosed = { [weak self] gameID, seconds in
            guard let self, let slug = self.webEntry(withID: gameID)?.catalogSlug else { return }
            self.usageStats.notePlayEnded(slug: slug, seconds: seconds)
        }
        playtimeTracker.onAppLaunched = { [weak self] _ in
            self?.tickPlaytimeTracking()
        }
        playtimeTracker.start()
        rebuildContinuePlayingTargets()
    }

    func tickPlaytimeTracking() {
        var knownPaths: [String: String] = [:]
        for exp in experiences {
            if let path = exp.filePath {
                knownPaths[exp.id] = path
            }
        }
        playtimeTracker.tick(knownLocalPaths: knownPaths)
    }

    // MARK: - Chrome App Mode Controls

    func setWebAppModeEnabled(_ enabled: Bool) {
        webAppModeEnabled = enabled
        UserDefaults.standard.set(enabled, forKey: Self.webAppModeDefaultsKey)
        postBanner(enabled
            ? "Web games launch in frameless Chrome App Window (real cookies kept)"
            : "Web games launch in default browser tabs")
    }

    func setPreferredBrowser(_ browserID: String) {
        preferredBrowserID = browserID
        UserDefaults.standard.set(browserID, forKey: Self.preferredBrowserDefaultsKey)
        let name = availableBrowsers.first(where: { $0.id == browserID })?.name ?? browserID
        postBanner("Web App Mode browser → \(name)")
    }

    func setPreferredChromeProfile(_ profileDir: String) {
        preferredChromeProfile = profileDir
        UserDefaults.standard.set(profileDir, forKey: Self.preferredChromeProfileDefaultsKey)
        let label = availableChromeProfiles.first(where: { $0.id == profileDir })?.displayName ?? profileDir
        postBanner("Chrome profile → \(label)")
    }

    func revealChromeExtensionFolder() {
        let path = browserLauncher.chromeExtensionPath
        NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: path)])
        postBanner("Revealed CAPSLOCK Chrome Bridge extension — Load Unpacked in chrome://extensions")
    }

    func openChromeExtensionsPage() {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString("chrome://extensions", forType: .string)
        revealChromeExtensionFolder()
        postBanner("Copied `chrome://extensions` & revealed CAPSLOCK Chrome Bridge folder")
    }

    // MARK: - Library Stats, Favorites, Collections & Custom Cover

    func stats(for gameID: String) -> GameLibraryStats {
        libraryStats[gameID] ?? GameLibraryStats(gameID: gameID)
    }

    func isFavorite(_ gameID: String) -> Bool {
        libraryStats[gameID]?.isFavorite ?? false
    }

    func isGameRunning(_ gameID: String) -> Bool {
        runningGameIDs.contains(gameID)
    }

    func toggleFavorite(_ gameID: String, title: String) {
        var entry = stats(for: gameID)
        entry.isFavorite.toggle()
        libraryStats[gameID] = entry
        libraryStatsService.save(libraryStats)
        rebuildContinuePlayingTargets()
        postBanner(entry.isFavorite ? "★ Favorited \(title)" : "Removed \(title) from Favorites")
    }

    func setCollection(_ collection: String?, for gameID: String, title: String) {
        var entry = stats(for: gameID)
        entry.collection = (entry.collection == collection) ? nil : collection
        libraryStats[gameID] = entry
        libraryStatsService.save(libraryStats)
        rebuildContinuePlayingTargets()
        if let active = entry.collection {
            postBanner("Added \(title) → \(active)")
        } else {
            postBanner("Cleared collection tag on \(title)")
        }
    }

    func updateCustomCover(_ urlOrPath: String?, for gameID: String, title: String) {
        var entry = stats(for: gameID)
        let clean = urlOrPath?.trimmingCharacters(in: .whitespacesAndNewlines)
        entry.customCoverURL = (clean?.isEmpty == false) ? clean : nil
        libraryStats[gameID] = entry
        libraryStatsService.save(libraryStats)
        rebuildContinuePlayingTargets()
        postBanner(entry.customCoverURL != nil ? "Updated custom cover art for \(title)" : "Reset cover art for \(title)")
    }

    func pickCustomCoverFile(for gameID: String, title: String) {
        let panel = NSOpenPanel()
        panel.title = "Choose Cover Art for \(title)"
        panel.allowedContentTypes = [.png, .jpeg, .webP, .heic]
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = false
        if panel.runModal() == .OK, let url = panel.url {
            updateCustomCover(url.path, for: gameID, title: title)
        }
    }

    func updatePreFlightProfile(
        for gameID: String,
        launchArgs: String? = nil,
        autoOBS: Bool? = nil,
        copilotID: String? = nil,
        clearCopilot: Bool = false,
        preferAppWindow: Bool? = nil,
        enableMetalHUD: Bool? = nil,
        preferredAudioOutputUID: String? = nil,
        clearAudioOutput: Bool = false
    ) {
        var entry = stats(for: gameID)
        if let launchArgs { entry.launchArgs = launchArgs }
        if let autoOBS { entry.autoStartOBSReplay = autoOBS }
        if clearCopilot {
            entry.preferredCopilotID = nil
        } else if let copilotID {
            entry.preferredCopilotID = copilotID
        }
        if let preferAppWindow { entry.preferAppWindow = preferAppWindow }
        if let enableMetalHUD { entry.enableMetalHUD = enableMetalHUD }
        if clearAudioOutput {
            entry.preferredAudioOutputUID = nil
        } else if let preferredAudioOutputUID {
            entry.preferredAudioOutputUID = preferredAudioOutputUID
        }
        libraryStats[gameID] = entry
        libraryStatsService.save(libraryStats)
    }

    func recordGameLaunch(gameID: String, title: String, filePath: String? = nil, isWeb: Bool = false) {
        // Asking Steam to install a game is not playing it.
        if steamLibraryItems.contains(where: { $0.id == gameID }) {
            if autoHideOnLaunch { onDismissOverlay?() }
            return
        }
        var entry = stats(for: gameID)
        entry.launchCount += 1
        entry.lastPlayedAt = Date()
        libraryStats[gameID] = entry
        libraryStatsService.save(libraryStats)

        playtimeTracker.startSession(gameID: gameID, title: title, filePath: filePath, isWeb: isWeb)
        followGameForClips(gameID: gameID, title: title, filePath: filePath, isWeb: isWeb)
        rebuildContinuePlayingTargets()
        broadcastDiscordPresence(title: title, surfaceLabel: effectiveSurface.displayName)
        broadcastPartyPresence(activity: "Playing \(title)")

        if autoHideOnLaunch {
            hudPins.autoMode = true
            onHUDSettingsChanged?()
            onDismissOverlay?()
        }
    }

    func focusOrLaunchGame(_ target: GameDetailTarget) {
        if isGameRunning(target.id), playtimeTracker.focusRunningGame(gameID: target.id) {
            postBanner("Switched to running \(target.title)")
            if autoHideOnLaunch {
                onDismissOverlay?()
            }
            return
        }
        launchGameDetail(target)
    }

    func quitRunningGame(_ gameID: String, title: String) {
        playtimeTracker.stopSession(gameID: gameID)
        postBanner("Ended \(title) session & saved playtime")
    }

    // MARK: - Detail Drawer, Pre-Flight Execution & Continue Playing Shelf

    func makeDetailTarget(for entry: PlayableWebEntry) -> GameDetailTarget {
        GameDetailTarget(
            id: entry.id,
            title: entry.title,
            subtitle: entry.subtitle,
            platformLabel: entry.platform.domain.uppercased(),
            genreOrBadge: entry.genre,
            artworkStyle: Self.artworkStyleFor(platform: entry.platform),
            artworkName: entry.artworkName,
            localImagePath: nil,
            remoteImageURL: entry.thumbnailURL,
            pageURLForOG: entry.urlString,
            localFilePath: nil,
            webURLString: entry.urlString,
            hasDailySeed: entry.hasDailySeed,
            sessionMinutes: entry.sessionMinutes,
            juiceScore: entry.juiceScore,
            playableEntry: entry,
            localExperience: nil
        )
    }

    func makeDetailTarget(for exp: ExperienceItem) -> GameDetailTarget {
        GameDetailTarget(
            id: exp.id,
            title: exp.title,
            subtitle: exp.subtitle,
            platformLabel: (exp.surface == .steam ? exp.sourceLabel : exp.surface.displayName).uppercased(),
            genreOrBadge: exp.isLocalDiscovery ? "Installed Locally" : exp.badge,
            artworkStyle: Self.artworkStyleFor(surface: exp.surface),
            artworkName: exp.artworkName,
            localImagePath: exp.localImagePath,
            remoteImageURL: exp.remoteImageURL,
            pageURLForOG: nil,
            localFilePath: exp.filePath,
            webURLString: exp.launchURL?.absoluteString,
            hasDailySeed: false,
            sessionMinutes: exp.surface == .steam ? 25 : 20,
            juiceScore: 92,
            playableEntry: nil,
            localExperience: exp
        )
    }

    func openGameDetail(for entry: PlayableWebEntry) {
        showLiveOpsDrawer = false
        let target = makeDetailTarget(for: entry)
        selectedGameDetail = target
        refreshCaptures(for: target)
    }

    func openGameDetail(for exp: ExperienceItem) {
        showLiveOpsDrawer = false
        let target = makeDetailTarget(for: exp)
        selectedGameDetail = target
        refreshCaptures(for: target)
    }

    func launchGameDetail(_ target: GameDetailTarget) {
        let profile = stats(for: target.id)

        // Pre-Flight Step 0: Optional Per-Game CoreAudio Output Switch
        if let audioUID = profile.preferredAudioOutputUID, !audioUID.isEmpty {
            selectAudioOutput(uid: audioUID)
        }

        // Pre-Flight Step 1: Real OBS WebSocket v5 Replay Buffer Arm
        if profile.autoStartOBSReplay {
            startOBSReplayBuffer()
        }

        // Pre-Flight Step 2: Optional Preferred AI Co-Pilot
        if let copilotID = profile.preferredCopilotID, !copilotID.isEmpty {
            dispatchAgent(copilotID, task: "Pre-Flight co-pilot armed for \(target.title)")
        }

        // Pre-Flight Step 3: Launch native app (with optional flags + Apple Metal HUD) or Web Game (Chrome App Mode)
        if let web = target.playableEntry {
            launchPlayableWeb(web, preferAppWindowOverride: profile.preferAppWindow)
            recordGameLaunch(gameID: target.id, title: target.title, filePath: nil, isWeb: true)
        } else if let exp = target.localExperience {
            let trimmedArgs = profile.launchArgs.trimmingCharacters(in: .whitespacesAndNewlines)
            if let path = exp.filePath, path.hasSuffix(".app"), (!trimmedArgs.isEmpty || profile.enableMetalHUD) {
                launchMacApp(atPath: path, title: exp.title, rawArgs: trimmedArgs, enableMetalHUD: profile.enableMetalHUD)
            } else {
                launchExperience(exp)
            }
            recordGameLaunch(gameID: target.id, title: target.title, filePath: exp.filePath, isWeb: false)
        }
    }

    func playWithSquad(_ target: GameDetailTarget) {
        let invite = myShiftInviteLink()
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(invite, forType: .string)
        launchGameDetail(target)
        postBanner("Squad Launch: \(target.title) · copied capslock:// invite & updated Discord RPC")
    }

    private func launchMacApp(atPath path: String, title: String, rawArgs: String, enableMetalHUD: Bool) {
        let parts = rawArgs.split(separator: " ").map(String.init)
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/bin/open")
        var env = ProcessInfo.processInfo.environment
        if enableMetalHUD {
            env["MTL_HUD_ENABLED"] = "1"
        }
        proc.environment = env

        var arguments = ["-a", path]
        if !parts.isEmpty {
            arguments.append("--args")
            arguments.append(contentsOf: parts)
        }
        proc.arguments = arguments

        do {
            try proc.run()
            let hudNote = enableMetalHUD ? " + Apple Metal FPS HUD" : ""
            postBanner("Launched \(title)\(hudNote)")
        } catch {
            NSWorkspace.shared.open(URL(fileURLWithPath: path))
            postBanner("Launched \(title)")
        }
    }

    /// Cached running & most recently played targets (rebuilt only on launch/stats/catalog mutation, never on hover).
    var continuePlayingTargets: [GameDetailTarget] {
        cachedContinuePlayingTargets
    }

    func rebuildContinuePlayingTargets() {
        var allByID: [String: GameDetailTarget] = [:]
        allByID.reserveCapacity(catalogGames.count + playableWebEntries.count + experiences.count)
        for game in catalogGames where isGameRunning(game.id) || stats(for: game.id).lastPlayedAt != nil {
            allByID[game.id] = makeDetailTarget(for: game)
        }
        for web in playableWebEntries {
            allByID[web.id] = makeDetailTarget(for: web)
        }
        for exp in experiences {
            allByID[exp.id] = makeDetailTarget(for: exp)
        }
        for exp in steamLibraryItems where stats(for: exp.id).lastPlayedAt != nil && allByID[exp.id] == nil {
            allByID[exp.id] = makeDetailTarget(for: exp)
        }

        let candidates = allByID.values.filter { target in
            isGameRunning(target.id) || stats(for: target.id).lastPlayedAt != nil
        }

        cachedContinuePlayingTargets = candidates.sorted { lhs, rhs in
            let lRun = isGameRunning(lhs.id)
            let rRun = isGameRunning(rhs.id)
            if lRun != rRun { return lRun }
            let lDate = stats(for: lhs.id).lastPlayedAt ?? .distantPast
            let rDate = stats(for: rhs.id).lastPlayedAt ?? .distantPast
            return lDate > rDate
        }.prefix(4).map { $0 }
    }

    // MARK: - Big-Picture Keyboard & Gamepad Grid Navigation

    func movePlayFocus(dx: Int, dy: Int) {
        guard !orderedPlayItemIDs.isEmpty else { return }
        let cols = compactGridMode ? 4 : 3
        guard let currentID = focusedPlayItemID,
              let idx = orderedPlayItemIDs.firstIndex(of: currentID) else {
            focusedPlayItemID = orderedPlayItemIDs.first
            return
        }

        let nextIdx = idx + dx + (dy * cols)
        let clamped = min(max(nextIdx, 0), orderedPlayItemIDs.count - 1)
        focusedPlayItemID = orderedPlayItemIDs[clamped]
    }

    func confirmFocusedPlayItem() {
        if let detail = selectedGameDetail {
            launchGameDetail(detail)
            return
        }
        guard let id = focusedPlayItemID ?? orderedPlayItemIDs.first else { return }
        if let web = webEntry(withID: id) {
            launchPlayableWeb(web)
            recordGameLaunch(gameID: web.id, title: web.title, filePath: nil, isWeb: true)
        } else if let exp = localExperience(withID: id) {
            launchExperience(exp)
            recordGameLaunch(gameID: exp.id, title: exp.title, filePath: exp.filePath, isWeb: false)
        }
    }

    func openDetailForFocusedPlayItem() {
        guard let id = focusedPlayItemID ?? orderedPlayItemIDs.first else { return }
        if let web = webEntry(withID: id) {
            openGameDetail(for: web)
        } else if let exp = localExperience(withID: id) {
            openGameDetail(for: exp)
        }
    }

    func toggleFavoriteOnFocusedPlayItem() {
        let targetID = selectedGameDetail?.id ?? focusedPlayItemID ?? orderedPlayItemIDs.first
        guard let id = targetID else { return }
        if let web = webEntry(withID: id) {
            toggleFavorite(web.id, title: web.title)
        } else if let exp = localExperience(withID: id) {
            toggleFavorite(exp.id, title: exp.title)
        }
    }

    // MARK: - Per-Game Screenshot & Clip Gallery

    func refreshCaptures(for target: GameDetailTarget) {
        let lastPlayed = stats(for: target.id).lastPlayedAt
        let service = mediaGallery
        Task {
            let items = await Task.detached(priority: .userInitiated) {
                service.loadCaptures(for: target.id, gameTitle: target.title, lastPlayedAt: lastPlayed)
            }.value
            if self.selectedGameDetail?.id == target.id {
                self.selectedGameCaptures = items
            }
        }
    }

    func captureScreenshotForGame(_ target: GameDetailTarget) {
        // Without permission macOS still hands over a picture, but only of the empty desktop.
        guard clipRecorder.hasPermission else {
            CGRequestScreenCaptureAccess()
            postBanner(Self.screenRecordingHint)
            return
        }
        let service = mediaGallery
        Task {
            let path = await Task.detached(priority: .userInitiated) {
                service.captureScreenshot(for: target.id)
            }.value
            if let path {
                self.refreshCaptures(for: target)
                self.postBanner("Captured screenshot → \(URL(fileURLWithPath: path).lastPathComponent)")
                self.logTimeline(kind: .system, title: "Captured Screenshot", detail: target.title)
            } else {
                self.postBanner("Screenshot capture unavailable — check Screen Recording permission")
            }
        }
    }

    // MARK: - Utilities

    func revealInFinder(path: String) {
        NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: path)])
        postBanner("Revealed in Finder")
    }

    func summonAICoPilot(for target: GameDetailTarget) {
        selectedGameDetail = nil
        selectedTab = .squad
        dispatchAgent(
            "claude_duet",
            task: "Co-pilot ready for \(target.title) (\(target.platformLabel)) — strategy, mods, and live tuning."
        )
    }

    var favoriteCount: Int {
        libraryStats.values.filter(\.isFavorite).count
    }

    static func artworkStyleFor(platform: WebGamePlatform) -> WorldArtworkBannerView.Style {
        switch platform {
        case .local, .web: .neonDash
        case .clay: .clay
        case .spawn: .spawn
        case .opengame: .opengame
        case .astrocade: .astrocade
        case .remix: .remix
        case .meshy: .meshy
        case .itch: .itch
        case .rosebud: .rosebud
        case .spline: .spline
        case .spatial: .spatial
        case .hfSpaces: .hfSpaces
        case .cloud: .cloud
        }
    }

    static func artworkStyleFor(surface: SurfaceKind) -> WorldArtworkBannerView.Style {
        switch surface {
        case .unreal: .unreal
        case .steam: .steam
        case .vr: .vr
        case .spawn: .spawn
        default: .neonDash
        }
    }
}
