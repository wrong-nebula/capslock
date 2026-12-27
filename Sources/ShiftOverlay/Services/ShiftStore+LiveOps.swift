import AppKit
import Foundation

extension ShiftStore {
    var localDemoGameURL: URL {
        if let bundled = Bundle.main.resourceURL?.appendingPathComponent("web-sdk/demo.html"),
           FileManager.default.fileExists(atPath: bundled.path) {
            return bundled
        }
        return URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
            .appendingPathComponent("web-sdk/demo.html")
    }

    func setupLiveOps() {
        seedLiveOpsDefaults()
        playableWebEntries = webDiscovery.loadCatalog(localDemoURL: localDemoGameURL)

        localDaemon.onLiveSession = { [weak self] req in
            guard let self else {
                return LocalMeshDaemonService.LiveParamsResponse(ok: true, gameId: req.gameId, version: 1, params: [:])
            }
            let incomingTunables = (req.tunables?.isEmpty == false) ? req.tunables! : self.activeLiveSession.tunables
            self.activeLiveSession = LiveGameSession(
                gameId: req.gameId,
                title: req.title,
                platform: req.platform ?? "web",
                url: req.url ?? self.localDemoGameURL.absoluteString,
                seed: req.seed ?? Self.todayDailySeed(),
                tunables: incomingTunables,
                score: 0,
                elapsedMs: 0,
                deltaMs: 0,
                rivalName: self.ghostRuns.first?.playerName ?? "Maya Lin",
                dailyRank: max(1, self.ghostRuns.count),
                runState: "playing",
                isConnectedLive: true
            )
            self.liveParamsVersion += 1
            self.showLiveOpsDrawer = true
            self.onHUDSettingsChanged?()
            self.logTimeline(
                kind: .liveOps,
                title: "Live Session: \(req.title)",
                detail: "Platform: \(req.platform ?? "web") · Seed #\(self.activeLiveSession.seed) · \(incomingTunables.count) tunables"
            )
            self.postBanner("Live-Ops connected → \(req.title) (\(incomingTunables.count) sliders)")
            return self.currentLiveParamsResponse(for: req.gameId)
        }

        localDaemon.onLiveTelemetry = { [weak self] req in
            guard let self else { return }
            var updated = self.activeLiveSession
            updated.isConnectedLive = true
            updated.score = req.score
            updated.elapsedMs = req.elapsedMs
            if let delta = req.deltaMs {
                updated.deltaMs = delta
            }
            if let state = req.state {
                updated.runState = state
            }
            if let rival = req.rivalName, !rival.isEmpty {
                updated.rivalName = rival
            }
            if let checkpoint = req.checkpoint, !checkpoint.isEmpty {
                updated.checkpoint = checkpoint
            }
            if let speedKmh = req.speedKmh, speedKmh.isFinite, speedKmh >= 0 {
                updated.speedKmh = speedKmh
            }
            // Zero-allocation rank calculation against stored ghosts
            var betterCount = 0
            for run in self.ghostRuns where run.gameId == req.gameId && run.score > req.score {
                betterCount += 1
            }
            updated.dailyRank = betterCount + 1
            // Coalesce into a single @Observable write only when state actually changed
            if updated != self.activeLiveSession {
                self.activeLiveSession = updated
            }
        }

        localDaemon.onLiveRun = { [weak self] req in
            guard let self else { return "Unavailable" }
            let seed = req.seed ?? self.activeLiveSession.seed
            let hash = req.ghostHash ?? "gh_\(UUID().uuidString.prefix(8))"
            let run = GhostRun(
                id: UUID().uuidString,
                gameId: req.gameId,
                seed: seed,
                playerName: req.playerName ?? "You",
                isAIAgent: false,
                score: req.score,
                elapsedMs: req.elapsedMs,
                ghostHash: hash,
                checkpoints: req.checkpoints ?? []
            )
            self.ghostRuns.append(run)
            self.ghostRuns.sort { $0.score > $1.score }
            self.activeLiveSession.runState = "finished"
            self.activeLiveSession.score = req.score
            self.activeLiveSession.elapsedMs = req.elapsedMs
            let sameGameRuns = self.ghostRuns.filter { $0.gameId == req.gameId && $0.seed == seed }
            let rank = (sameGameRuns.firstIndex(where: { $0.id == run.id }) ?? 0) + 1
            self.activeLiveSession.dailyRank = rank

            let sec = String(format: "%.2fs", Double(req.elapsedMs) / 1000.0)
            self.logTimeline(
                kind: .liveOps,
                title: "Run Recorded · Rank #\(rank) (\(req.score) pts)",
                detail: "\(self.activeLiveSession.title) · Seed #\(seed) · \(sec) · ghost \(hash)"
            )
            self.postBanner("New Run: \(req.score) pts (#\(rank)) · Ghost saved (\(hash))")
            return "Rank #\(rank) · \(hash)"
        }

        localDaemon.onGetLiveGhosts = { [weak self] gameId, seed in
            guard let self else { return [] }
            return self.ghostRuns.filter { run in
                let gameMatch = gameId == nil || gameId?.isEmpty == true || run.gameId == gameId
                let seedMatch = seed == nil || seed?.isEmpty == true || run.seed == seed
                return gameMatch && seedMatch
            }
        }

        localDaemon.onGetLiveParams = { [weak self] gameId in
            guard let self else {
                return LocalMeshDaemonService.LiveParamsResponse(ok: true, gameId: gameId ?? "", version: 0, params: [:])
            }
            return self.currentLiveParamsResponse(for: gameId ?? self.activeLiveSession.gameId)
        }

        localDaemon.onLivePresence = { [weak self] req in
            guard let self else { return }
            var updated = self.activeLiveSession
            updated.isConnectedLive = true
            updated.gameId = req.gameId
            if !req.world.isEmpty {
                updated.title = req.world
            }
            if updated != self.activeLiveSession {
                self.activeLiveSession = updated
            }
        }

        localDaemon.onLiveParamsPush = { [weak self] req in
            guard let self else { return "Unavailable" }
            let mustApprove = req.requireApproval ?? (req.proposedBy != nil)
            if mustApprove {
                let pending = PendingLiveOpsPatch(
                    id: UUID().uuidString,
                    gameId: req.gameId,
                    gameTitle: self.activeLiveSession.title,
                    proposedBy: req.proposedBy ?? "@external/director",
                    reason: req.reason ?? "Proposed live parameter balance adjustment",
                    patch: req.patch,
                    timestampLabel: Self.shortTimeString()
                )
                self.pendingLiveOpsPatches.insert(pending, at: 0)
                self.logTimeline(
                    kind: .liveOps,
                    title: "[!] Patch Proposal from \(pending.proposedBy)",
                    detail: pending.reason
                )
                self.postBanner("[!] Live-Ops patch from \(pending.proposedBy) awaits approval")
                return "Queued in CAPSLOCK Menubar [!] Approval Gate"
            } else {
                self.applyLiveParamPatch(req.patch, source: req.proposedBy ?? "Daemon")
                return "Applied \(req.patch.count) live params"
            }
        }

        localDaemon.onLiveChallenge = { [weak self] req in
            guard let self else { return "Unavailable" }
            self.sendGhostChallenge(toFriendID: req.friendId)
            return "Challenge dispatched"
        }
    }

    func currentLiveParamsResponse(for gameId: String) -> LocalMeshDaemonService.LiveParamsResponse {
        var map: [String: Double] = [:]
        for p in activeLiveSession.tunables {
            map[p.key] = p.value
        }
        return LocalMeshDaemonService.LiveParamsResponse(
            ok: true,
            gameId: gameId,
            version: liveParamsVersion,
            params: map
        )
    }

    func updateLiveParam(key: String, value: Double, source: String = "Slider") {
        guard value.isFinite else { return }
        guard let idx = activeLiveSession.tunables.firstIndex(where: { $0.key.lowercased() == key.lowercased() || $0.label.lowercased().contains(key.lowercased()) }) else {
            postBanner("No live tunable matching '\(key)'")
            return
        }
        let param = activeLiveSession.tunables[idx]
        let clamped = min(max(value, param.minValue), param.maxValue)
        activeLiveSession.tunables[idx].value = clamped
        liveParamsVersion += 1
        let formatted = String(format: "%.2f", clamped)
        if source != "Slider" {
            logTimeline(kind: .liveOps, title: "Live Tune (\(source)): \(param.key) = \(formatted)", detail: activeLiveSession.title)
            postBanner("Live Tune → \(param.label) = \(formatted)\(param.unit ?? "")")
        }
    }

    func applyLiveParamPatch(_ patch: [String: Double], source: String) {
        var summaryParts: [String] = []
        for (key, val) in patch {
            guard val.isFinite else { continue }
            if let idx = activeLiveSession.tunables.firstIndex(where: { $0.key.lowercased() == key.lowercased() }) {
                let p = activeLiveSession.tunables[idx]
                let clamped = min(max(val, p.minValue), p.maxValue)
                activeLiveSession.tunables[idx].value = clamped
                summaryParts.append("\(p.key)=\(String(format: "%.2f", clamped))")
            }
        }
        guard !summaryParts.isEmpty else { return }
        liveParamsVersion += 1
        let summary = summaryParts.joined(separator: ", ")
        logTimeline(kind: .liveOps, title: "Live-Ops Patch Applied (\(source))", detail: "\(activeLiveSession.title): \(summary)")
        postBanner("Pushed Live-Ops patch → \(summary)")
    }

    func resetLiveTunablesToDefault() {
        let defaults: [String: Double] = [
            "gravity": 0.85,
            "speed": 1.0,
            "jumpForce": 1.0,
            "hitstopMs": 35,
            "timeScale": 1.0
        ]
        applyLiveParamPatch(defaults, source: "Reset")
    }

    func simulateAIDirectorProposal() {
        let patch = PendingLiveOpsPatch(
            id: UUID().uuidString,
            gameId: activeLiveSession.gameId,
            gameTitle: activeLiveSession.title,
            proposedBy: "@you/claude (Live-Ops Director)",
            reason: "Telemetry spike: 78% of squad clips obstacle #3 — easing gravity (0.68) & bumping jumpForce (1.14).",
            patch: ["gravity": 0.68, "jumpForce": 1.14],
            timestampLabel: Self.shortTimeString()
        )
        pendingLiveOpsPatches.insert(patch, at: 0)
        logTimeline(kind: .liveOps, title: "[!] AI Live-Ops Hotfix Proposed", detail: patch.reason)
        postBanner("[!] AI Director proposed live balance hotfix — approve in Live-Ops or Menubar")
    }

    func approveLiveOpsPatch(_ patchID: String) {
        guard let idx = pendingLiveOpsPatches.firstIndex(where: { $0.id == patchID }) else { return }
        let patch = pendingLiveOpsPatches.remove(at: idx)
        applyLiveParamPatch(patch.patch, source: patch.proposedBy)
    }

    func denyLiveOpsPatch(_ patchID: String) {
        guard let idx = pendingLiveOpsPatches.firstIndex(where: { $0.id == patchID }) else { return }
        let patch = pendingLiveOpsPatches.remove(at: idx)
        logTimeline(kind: .liveOps, title: "Denied Live-Ops Patch", detail: "\(patch.proposedBy): \(patch.reason)")
        postBanner("Denied hotfix from \(patch.proposedBy)")
    }

    func sendGhostChallenge(toFriendID friendID: String) {
        let friend = friends.first(where: { $0.id == friendID || $0.name.lowercased().contains(friendID.lowercased()) })
        let friendName = friend?.name ?? friendID
        let best = ghostRuns.first(where: { $0.playerName == "You" }) ?? ghostRuns.first
        let score = best?.score ?? max(activeLiveSession.score, 1280)
        let elapsed = best?.elapsedMs ?? max(activeLiveSession.elapsedMs, 24_800)
        let hash = best?.ghostHash ?? "gh_shift94"
        let seed = activeLiveSession.seed
        let deepLink = "\(localDemoGameURL.absoluteString)?seed=\(seed)&ghost=\(hash)&challenger=You&target=\(score)"

        let challenge = GhostChallenge(
            id: UUID().uuidString,
            fromName: "You",
            toFriendID: friend?.id ?? friendID,
            gameId: activeLiveSession.gameId,
            gameTitle: activeLiveSession.title,
            seed: seed,
            targetScore: score,
            targetElapsedMs: elapsed,
            ghostHash: hash,
            deepLink: deepLink,
            status: "sent"
        )
        ghostChallenges.insert(challenge, at: 0)

        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(deepLink, forType: .string)

        logTimeline(
            kind: .liveOps,
            title: "Challenged \(friendName) (\(score) pts)",
            detail: "\(activeLiveSession.title) · Seed #\(seed) · Deep link copied"
        )
        postBanner("Challenged \(friendName) to beat \(score) pts · ghost link copied")
    }

    func acceptGhostChallenge(_ challenge: GhostChallenge) {
        if let idx = ghostChallenges.firstIndex(where: { $0.id == challenge.id }) {
            ghostChallenges[idx].status = "accepted"
        }
        activeLiveSession.seed = challenge.seed
        activeLiveSession.rivalName = challenge.fromName
        launchLocalDemoGame(seed: challenge.seed, rival: challenge.fromName)
        logTimeline(kind: .liveOps, title: "Racing \(challenge.fromName)'s Ghost", detail: "\(challenge.gameTitle) · Seed #\(challenge.seed)")
    }

    func launchPlayableWeb(_ entry: PlayableWebEntry, preferAppWindowOverride: Bool? = nil) {
        guard let url = URL(string: entry.urlString) else { return }
        // Go by the address, not the platform label: only the built-in demo is a file.
        if url.isFileURL {
            launchLocalDemoGame()
            return
        }
        recordCatalogPlay(entry, searchQuery: isBrowsingLibrary ? catalogQuery : "")
        let useAppWindow = webAppModeEnabled && (preferAppWindowOverride ?? stats(for: entry.id).preferAppWindow)
        let launchedVia = browserLauncher.launch(
            url: url,
            useAppMode: useAppWindow,
            preferredBrowserID: preferredBrowserID,
            chromeProfileDir: preferredChromeProfile
        )
        manualSurfaceOverride = .spawn
        logTimeline(
            kind: .liveOps,
            title: "Launched \(entry.title) (\(launchedVia))",
            detail: "\(entry.urlString) · Adapter: \(entry.platform.sdkAdapterLabel)"
        )
        postBanner("Opened \(entry.title) in \(launchedVia)")
    }

    func pinPlayableWebURL(title: String, urlString: String, platformOverride: WebGamePlatform?) {
        let cleanURL = urlString.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanURL.isEmpty else { return }
        let normalizedURL = cleanURL.contains("://") ? cleanURL : "https://\(cleanURL)"
        let platform = platformOverride ?? PlayableWebDiscoveryService.inferPlatform(from: normalizedURL)
        let cleanTitle = title.trimmingCharacters(in: .whitespacesAndNewlines)
        let finalTitle = cleanTitle.isEmpty ? (URL(string: normalizedURL)?.host ?? "Pinned World") : cleanTitle

        let entry = PlayableWebEntry(
            id: "pin-\(UUID().uuidString.prefix(8))",
            title: finalTitle,
            subtitle: "Pinned · \(platform.domain) · \(platform.sdkAdapterLabel)",
            platform: platform,
            genre: "Pinned Playable",
            urlString: normalizedURL,
            hasDailySeed: true,
            activePlayers: 1,
            isUserPinned: true
        )
        _ = webDiscovery.saveUserPinned(entry)
        playableWebEntries = webDiscovery.loadCatalog(localDemoURL: localDemoGameURL)
        rebuildContinuePlayingTargets()
        logTimeline(kind: .liveOps, title: "Pinned Playable: \(finalTitle)", detail: normalizedURL)
        postBanner("Pinned \(finalTitle) → ~/.config/capslock/worlds.json")

        // Progressive Enhancement (capslock/0.1): asynchronously probe /.well-known/capslock.json
        if let targetURL = URL(string: normalizedURL) {
            let pinnedID = entry.id
            Task { [weak self] in
                let service = CapslockManifestService()
                guard let manifest = await service.resolveManifest(for: targetURL) else { return }
                await MainActor.run {
                    guard let self else { return }
                    let enriched = CapslockManifestService.toPlayableWebEntry(manifest, isUserPinned: true)
                    _ = self.webDiscovery.removeUserPinned(id: pinnedID)
                    _ = self.webDiscovery.saveUserPinned(enriched)
                    self.playableWebEntries = self.webDiscovery.loadCatalog(localDemoURL: self.localDemoGameURL)
                    self.rebuildContinuePlayingTargets()
                    self.postBanner("Enriched \(manifest.name) via /.well-known/capslock.json (\(manifest.spec))")
                }
            }
        }
    }

    func removePinnedPlayable(id: String) {
        _ = webDiscovery.removeUserPinned(id: id)
        playableWebEntries = webDiscovery.loadCatalog(localDemoURL: localDemoGameURL)
        rebuildContinuePlayingTargets()
        postBanner("Removed pinned playable")
    }

    func refreshPlayableDiscoveryFeeds() {
        playableWebEntries = webDiscovery.loadCatalog(localDemoURL: localDemoGameURL)
        Task {
            async let feeds = webDiscovery.fetchRemoteFeeds()
            await refreshCatalog()
            let remote = Array(catalogGames.prefix(16)) + (await feeds)
            if !remote.isEmpty {
                let existingIDs = Set(self.playableWebEntries.map(\.id))
                let unique = remote.filter { !existingIDs.contains($0.id) }
                self.playableWebEntries.insert(contentsOf: unique, at: 0)
                self.postBanner("Discovery refreshed · +\(unique.count) from remote feeds")
            } else {
                self.postBanner("Discovery refreshed · \(self.playableWebEntries.count) playable web + \(self.experiences.count) local")
            }
        }
    }

    func copyShiftLiveBookmarklet() {
        let snippet = "javascript:(s=>{s.src='http://127.0.0.1:\(daemonPort)/v1/sdk/capslock-live.js?auto=1';document.head.appendChild(s)})(document.createElement('script'))"
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(snippet, forType: .string)
        postBanner("Copied capslock-live.js injector bookmarklet (works on meshy.land, clay.now, spawn.co, opengame.io, remix.gg)")
    }

    func launchLocalDemoGame(seed: String? = nil, rival: String? = nil) {
        let s = seed ?? activeLiveSession.seed
        let r = rival ?? activeLiveSession.rivalName
        let launchedVia = browserLauncher.launch(
            url: Self.demoURL(localDemoGameURL, seed: s, rival: r),
            useAppMode: webAppModeEnabled,
            preferredBrowserID: preferredBrowserID,
            chromeProfileDir: preferredChromeProfile
        )
        postBanner("Launched Neon Dash (Seed #\(s)) in \(launchedVia) · capslock-live.js → :\(daemonPort)")
    }

    /// `Bundle.resourceURL` is relative to the app, so resolve it first. Without its `file://` part
    /// Chrome ignores the address and opens an empty tab.
    static func demoURL(_ page: URL, seed: String, rival: String) -> URL {
        page.absoluteURL.appending(queryItems: [
            URLQueryItem(name: "seed", value: seed),
            URLQueryItem(name: "rival", value: rival)
        ])
    }

    var formattedGhostDelta: String {
        let d = Double(activeLiveSession.deltaMs) / 1000.0
        if d <= 0 {
            return String(format: "%.2fs", d)
        }
        return String(format: "+%.2fs", d)
    }

    private func seedLiveOpsDefaults() {
        let seed = Self.todayDailySeed()
        activeLiveSession = LiveGameSession(
            gameId: "swingverse",
            title: "Swingverse",
            platform: "swingverse.app",
            url: "https://swingverse.app/",
            seed: seed,
            tunables: [
                TunableParam(key: "gravity", label: "Gravity", value: 0.85, minValue: 0.35, maxValue: 1.60, step: 0.05, unit: "g"),
                TunableParam(key: "speed", label: "Swing Speed", value: 1.00, minValue: 0.60, maxValue: 1.80, step: 0.05, unit: "×"),
                TunableParam(key: "jumpForce", label: "Web Launch", value: 1.00, minValue: 0.70, maxValue: 1.50, step: 0.05, unit: "×"),
                TunableParam(key: "hitstopMs", label: "Impact Freeze", value: 35, minValue: 0, maxValue: 120, step: 5, unit: "ms"),
                TunableParam(key: "timeScale", label: "Time Scale", value: 1.00, minValue: 0.50, maxValue: 1.50, step: 0.05, unit: "×")
            ],
            score: 8940,
            elapsedMs: 28_830,
            deltaMs: -420,
            rivalName: "Maya Lin",
            dailyRank: 2,
            runState: "idle",
            isConnectedLive: false
        )

        ghostRuns = [
            GhostRun(
                id: "ghost-maya",
                gameId: "swingverse",
                seed: seed,
                playerName: "Maya Lin",
                isAIAgent: false,
                score: 9420,
                elapsedMs: 28_410,
                ghostHash: "gh_maya_01",
                checkpoints: [5600, 11200, 16900, 22600, 28410]
            ),
            GhostRun(
                id: "ghost-grok-ai",
                gameId: "swingverse",
                seed: seed,
                playerName: "@kai/grok-ghost",
                isAIAgent: true,
                score: 8810,
                elapsedMs: 29_120,
                ghostHash: "gh_grok_ai",
                checkpoints: [5800, 11500, 17400, 23200, 29120]
            ),
            GhostRun(
                id: "ghost-sora",
                gameId: "swingverse",
                seed: seed,
                playerName: "Sora Vega",
                isAIAgent: false,
                score: 8190,
                elapsedMs: 30_050,
                ghostHash: "gh_sora_07",
                checkpoints: [6000, 12100, 18200, 24100, 30050]
            )
        ]

        ghostChallenges = [
            GhostChallenge(
                id: "chal-maya-1",
                fromName: "Maya Lin",
                toFriendID: "you",
                gameId: "swingverse",
                gameTitle: "Swingverse",
                seed: seed,
                targetScore: 9420,
                targetElapsedMs: 28_410,
                ghostHash: "gh_maya_01",
                deepLink: "https://swingverse.app/?seed=\(seed)&rival=Maya%20Lin",
                status: "incoming"
            )
        ]
    }

    nonisolated static func todayDailySeed() -> String {
        let comps = Calendar.current.dateComponents([.year, .month, .day], from: Date())
        return String(format: "%04d-%02d-%02d", comps.year ?? 2026, comps.month ?? 1, comps.day ?? 1)
    }
}
