import AppKit
import Foundation

extension ShiftStore {
    func setupSocialGraph() {
        let snapshot = socialPersistence.load()
        socialAccounts = snapshot.accounts
        discoveredCandidates = snapshot.discoveredCandidates
        discordRPCEnabled = snapshot.discordRPCEnabled
        socialLastSyncAt = snapshot.lastSyncAt

        // Merge saved live friends (deduplicated against seeded roster)
        for saved in snapshot.liveFriends {
            mergeLiveFriendIntoRoster(saved, persist: false)
        }

        // Auto-detect local Steam account from loginusers.vdf even before API key is added
        if socialAccounts[SocialProvider.steam.rawValue] == nil,
           let localSteam = steamSocialService.detectLocalSteamAccount() {
            socialAccounts[SocialProvider.steam.rawValue] = SocialAccountProfile(
                provider: .steam,
                handle: localSteam.personaName,
                displayName: localSteam.personaName,
                avatarURL: nil,
                externalID: localSteam.steamID64,
                authSource: "loginusers.vdf",
                connectedAt: Date()
            )
            persistSocialGraph()
        }

        loadSavedSteamLibrary()

        // Probe Discord local IPC availability
        isDiscordRPCConnected = discordRPCService.isDiscordIPCAvailable
        if isDiscordRPCConnected && socialAccounts[SocialProvider.discord.rawValue] == nil {
            socialAccounts[SocialProvider.discord.rawValue] = SocialAccountProfile(
                provider: .discord,
                handle: "Discord IPC",
                displayName: "Discord Rich Presence",
                avatarURL: nil,
                externalID: nil,
                authSource: "Local IPC Socket",
                connectedAt: Date()
            )
        }

        injectFriendPlayableWorlds()
    }

    func socialProfile(for provider: SocialProvider) -> SocialAccountProfile? {
        socialAccounts[provider.rawValue]
    }

    var connectedSocialCount: Int {
        socialAccounts.count
    }

    var liveDiscoveredFriendCount: Int {
        friends.filter(\.isLiveDiscovered).count
    }

    // MARK: - GitHub Connect (`gh` CLI Auto-Detect or Keychain PAT)

    func connectGitHubWithCLI() {
        isSyncingSocial = true
        Task {
            let service = self.githubSocialService
            let token = await Task.detached(priority: .userInitiated) {
                service.detectGHCLIToken()
            }.value

            guard let token else {
                self.isSyncingSocial = false
                self.postBanner("No `gh` CLI login found — paste a GitHub PAT or run `gh auth login`")
                return
            }
            await self.completeGitHubConnection(token: token, authSource: "gh CLI", storeInKeychain: false)
        }
    }

    func connectGitHub(pat: String) {
        let clean = pat.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        isSyncingSocial = true
        Task {
            await self.completeGitHubConnection(token: clean, authSource: "Keychain PAT", storeInKeychain: true)
        }
    }

    private func completeGitHubConnection(token: String, authSource: String, storeInKeychain: Bool) async {
        guard let profile = await githubSocialService.fetchAuthenticatedProfile(token: token) else {
            isSyncingSocial = false
            postBanner("GitHub authentication failed — check token or network access")
            return
        }

        if storeInKeychain {
            _ = socialKeychain.save(secret: token, account: "github_pat")
        }

        socialAccounts[SocialProvider.github.rawValue] = SocialAccountProfile(
            provider: .github,
            handle: "@\(profile.login)",
            displayName: profile.name,
            avatarURL: profile.avatarURL,
            externalID: profile.login,
            authSource: authSource,
            connectedAt: Date()
        )

        // Bonus: auto-link your X handle if published on your GitHub profile
        if let xHandle = profile.twitterUsername, socialAccounts[SocialProvider.x.rawValue] == nil {
            socialAccounts[SocialProvider.x.rawValue] = SocialAccountProfile(
                provider: .x,
                handle: "@\(xHandle)",
                displayName: profile.name,
                avatarURL: profile.avatarURL,
                externalID: xHandle,
                authSource: "GitHub Cross-Link",
                connectedAt: Date()
            )
        }

        let mutuals = await githubSocialService.discoverMutuals(token: token, limit: 12)
        mergeDiscoveredCandidates(mutuals)
        socialLastSyncAt = Date()
        persistSocialGraph()
        injectFriendPlayableWorlds()
        recomputeRecommendations()
        isSyncingSocial = false

        let xLinkedCount = mutuals.filter { $0.xHandle != nil }.count
        let playableCount = mutuals.filter { $0.playableURL != nil }.count
        postBanner("GitHub connected (@\(profile.login)) · \(mutuals.count) mutuals (\(xLinkedCount) X-linked, \(playableCount) playable)")
        logTimeline(kind: .system, title: "Connected GitHub @\(profile.login)", detail: "\(mutuals.count) mutuals discovered")
    }

    // MARK: - X (Twitter) Connect + Mutuals Import + Share Intents

    func connectX(handle: String) {
        let clean = handle
            .replacingOccurrences(of: "https://x.com/", with: "")
            .replacingOccurrences(of: "https://twitter.com/", with: "")
            .trimmingCharacters(in: CharacterSet(charactersIn: " @/\n\t"))
        guard !clean.isEmpty else { return }

        socialAccounts[SocialProvider.x.rawValue] = SocialAccountProfile(
            provider: .x,
            handle: "@\(clean)",
            displayName: "@\(clean)",
            avatarURL: nil,
            externalID: clean,
            authSource: "Linked Handle",
            connectedAt: Date()
        )
        persistSocialGraph()
        postBanner("Connected X account @\(clean) — X Portals & Challenge Cards live")
        logTimeline(kind: .system, title: "Connected X @\(clean)", detail: "Profile + X Challenge intents active")
    }

    func importXMutuals(_ rawText: String) {
        let parsed = socialPersistence.parseXHandlesImport(rawText)
        guard !parsed.isEmpty else {
            postBanner("Paste @handles (comma/newline) or X mutuals JSON")
            return
        }
        mergeDiscoveredCandidates(parsed)
        persistSocialGraph()
        postBanner("Imported \(parsed.count) X handles into Friend Radar")
    }

    func shareChallengeOnX(gameTitle: String? = nil, score: Int? = nil, seed: String? = nil) {
        let title = gameTitle ?? activeLiveSession.title
        let bestScore = score ?? max(activeLiveSession.score, ghostRuns.first?.score ?? 1420)
        let activeSeed = seed ?? activeLiveSession.seed
        let invite = myShiftInviteLink()
        let xTag = socialProfile(for: .x)?.handle ?? ""

        let text = "Beat my \(bestScore) pts run on \(title) (Daily Seed #\(activeSeed)) in CAPSLOCK \(xTag)\nJoin my squad & AI mesh: \(invite)"
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)

        if let url = socialPersistence.makeXShareIntentURL(text: text) {
            NSWorkspace.shared.open(url)
            postBanner("Opened X Challenge composer for \(title) (Seed #\(activeSeed))")
        } else {
            postBanner("Copied X Challenge card to clipboard")
        }
    }

    // MARK: - Steam Friends + Real-Time In-Game Presence

    func connectSteam(apiKey: String, manualSteamID: String = "") {
        let cleanKey = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        let localSteam = steamSocialService.detectLocalSteamAccount()
        let resolvedID = manualSteamID.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            ? (localSteam?.steamID64 ?? socialProfile(for: .steam)?.externalID ?? "")
            : manualSteamID.trimmingCharacters(in: .whitespacesAndNewlines)

        guard !resolvedID.isEmpty else {
            postBanner("No local Steam loginusers.vdf found — enter your 17-digit SteamID64")
            return
        }

        let persona = localSteam?.personaName ?? socialProfile(for: .steam)?.displayName ?? "Steam User"
        if !cleanKey.isEmpty {
            _ = socialKeychain.save(secret: cleanKey, account: "steam_web_api_key")
        }
        // Using a key replaces an earlier sign-in, which may be for another account.
        _ = socialKeychain.delete(account: Self.steamPassAccount)

        socialAccounts[SocialProvider.steam.rawValue] = SocialAccountProfile(
            provider: .steam,
            handle: persona,
            displayName: persona,
            avatarURL: nil,
            externalID: resolvedID,
            authSource: cleanKey.isEmpty ? "loginusers.vdf" : "Steam Web API + Keychain",
            connectedAt: Date()
        )
        persistSocialGraph()

        let effectiveKey = cleanKey.isEmpty ? socialKeychain.load(account: "steam_web_api_key") : cleanKey
        guard let effectiveKey, !effectiveKey.isEmpty else {
            postBanner("Detected SteamID \(resolvedID) — add a free Steam Web API Key to sync live friends")
            return
        }

        isSyncingSocial = true
        Task {
            let steamFriends = await self.steamSocialService.fetchFriends(steamID64: resolvedID, apiKey: effectiveKey)
            self.mergeDiscoveredCandidates(steamFriends)
            self.socialLastSyncAt = Date()
            self.persistSocialGraph()
            self.recomputeRecommendations()
            self.isSyncingSocial = false

            let inGame = steamFriends.filter { $0.currentGameName != nil }.count
            self.postBanner(steamFriends.isEmpty
                ? "Steam connected, but friend list is private or unreachable"
                : "Synced \(steamFriends.count) Steam friends (\(inGame) in-game right now)")
            await self.refreshSteamLibrary(announce: true)
        }
    }

    // MARK: - Unified Sync & Disconnect

    func syncAllSocialGraphs() {
        isSyncingSocial = true
        Task {
            var totalDiscovered = 0

            // 1. GitHub
            if socialProfile(for: .github) != nil {
                let keychainPAT = socialKeychain.load(account: "github_pat")
                let ghService = self.githubSocialService
                let token: String?
                if let keychainPAT {
                    token = keychainPAT
                } else {
                    token = await Task.detached(priority: .userInitiated) {
                        ghService.detectGHCLIToken()
                    }.value
                }
                if let token {
                    let mutuals = await githubSocialService.discoverMutuals(token: token, limit: 12)
                    mergeDiscoveredCandidates(mutuals)
                    totalDiscovered += mutuals.count
                }
            }

            // 2. Steam
            let steamFriends = await loadSteamFriends()
            mergeDiscoveredCandidates(steamFriends)
            totalDiscovered += steamFriends.count
            await refreshSteamLibrary(announce: false)

            // 2b. Bluesky ATProto
            if let bskyHandle = socialProfile(for: .bluesky)?.externalID {
                let bskyMutuals = await blueskySocialService.discoverMutuals(handle: bskyHandle, limit: 16)
                mergeDiscoveredCandidates(bskyMutuals)
                totalDiscovered += bskyMutuals.count
            }

            // 3. Discord IPC probe + Twitch Live statuses
            isDiscordRPCConnected = discordRPCService.isDiscordIPCAvailable
            refreshTwitchLiveStatuses()
            socialLastSyncAt = Date()
            persistSocialGraph()
            injectFriendPlayableWorlds()
            recomputeRecommendations()
            isSyncingSocial = false
            postBanner(totalDiscovered > 0
                ? "Social radar synced · \(totalDiscovered) live profiles refreshed"
                : "Social check complete — connect GitHub or Steam to pull live friends")
        }
    }

    func disconnectSocial(_ provider: SocialProvider) {
        socialAccounts.removeValue(forKey: provider.rawValue)
        switch provider {
        case .github: _ = socialKeychain.delete(account: "github_pat")
        case .steam: forgetSteam()
        case .x, .bluesky, .discord: break
        }
        persistSocialGraph()
        postBanner("Disconnected \(provider.displayName)")
    }

    // MARK: - Unified Friend Deduplication & Promotion

    func addDiscoveredFriend(_ candidate: DiscoveredFriendCandidate) {
        var platforms: [String] = []
        if candidate.githubHandle != nil { platforms.append("GH") }
        if candidate.xHandle != nil { platforms.append("X") }
        if candidate.blueskyHandle != nil { platforms.append("BSKY") }
        if candidate.steamID != nil { platforms.append("STEAM") }

        let friend = FriendPresence(
            id: candidate.id,
            name: candidate.name,
            initials: candidate.initials,
            surface: candidate.surface,
            activity: candidate.activity,
            joinURI: candidate.joinURI,
            inParty: false,
            isSpeaking: false,
            tintHex: candidate.surface == .steam ? "orange" : "teal",
            avatarURL: candidate.avatarURL,
            githubHandle: candidate.githubHandle,
            xHandle: candidate.xHandle,
            blueskyHandle: candidate.blueskyHandle,
            steamID: candidate.steamID,
            twitchHandle: candidate.twitchHandle,
            playableURL: candidate.playableURL,
            playableTitle: candidate.playableTitle,
            sourcePlatforms: platforms,
            isOnline: candidate.isOnline,
            isLiveDiscovered: true
        )

        mergeLiveFriendIntoRoster(friend, persist: true)
        discoveredCandidates.removeAll { $0.id == candidate.id }
        persistSocialGraph()
        injectFriendPlayableWorlds()
        recomputeRecommendations()
        postBanner("Added \(friend.name) to Squad (\(friend.linkedPlatformBadges.joined(separator: " · ")))")
    }

    func dismissDiscoveredCandidate(_ candidateID: String) {
        discoveredCandidates.removeAll { $0.id == candidateID }
        persistSocialGraph()
    }

    func mergeDiscoveredCandidatesFromSocial(_ incoming: [DiscoveredFriendCandidate]) {
        mergeDiscoveredCandidates(incoming)
    }

    private func mergeDiscoveredCandidates(_ incoming: [DiscoveredFriendCandidate]) {
        for cand in incoming {
            // Skip if already in active Squad (instead, enrich the existing Squad friend!)
            if let existingIdx = findMatchingFriendIndex(
                github: cand.githubHandle,
                x: cand.xHandle,
                steam: cand.steamID,
                name: cand.name
            ) {
                if friends[existingIdx].avatarURL == nil { friends[existingIdx].avatarURL = cand.avatarURL }
                if friends[existingIdx].githubHandle == nil { friends[existingIdx].githubHandle = cand.githubHandle }
                if friends[existingIdx].xHandle == nil { friends[existingIdx].xHandle = cand.xHandle }
                if friends[existingIdx].steamID == nil { friends[existingIdx].steamID = cand.steamID }
                if friends[existingIdx].playableURL == nil {
                    friends[existingIdx].playableURL = cand.playableURL
                    friends[existingIdx].playableTitle = cand.playableTitle
                }
                if cand.currentGameName != nil {
                    friends[existingIdx].activity = cand.activity
                    friends[existingIdx].isOnline = cand.isOnline
                }
                continue
            }

            // Merge with an existing discovered candidate if handles overlap (e.g. GitHub + X cross-link!)
            if let idx = discoveredCandidates.firstIndex(where: { existing in
                existing.id == cand.id ||
                (existing.githubHandle != nil && existing.githubHandle?.lowercased() == cand.githubHandle?.lowercased()) ||
                (existing.xHandle != nil && existing.xHandle?.lowercased() == cand.xHandle?.lowercased()) ||
                (existing.steamID != nil && existing.steamID == cand.steamID)
            }) {
                var merged = discoveredCandidates[idx]
                if merged.avatarURL == nil { merged.avatarURL = cand.avatarURL }
                if merged.githubHandle == nil { merged.githubHandle = cand.githubHandle }
                if merged.xHandle == nil { merged.xHandle = cand.xHandle }
                if merged.steamID == nil { merged.steamID = cand.steamID }
                if merged.playableURL == nil {
                    merged.playableURL = cand.playableURL
                    merged.playableTitle = cand.playableTitle
                }
                if cand.currentGameName != nil {
                    merged.activity = cand.activity
                    merged.currentGameName = cand.currentGameName
                    merged.isOnline = cand.isOnline
                }
                discoveredCandidates[idx] = merged
            } else {
                discoveredCandidates.append(cand)
            }
        }
    }

    private func mergeLiveFriendIntoRoster(_ incoming: FriendPresence, persist: Bool) {
        if let idx = findMatchingFriendIndex(
            github: incoming.githubHandle,
            x: incoming.xHandle,
            steam: incoming.steamID,
            name: incoming.name
        ) {
            if friends[idx].avatarURL == nil { friends[idx].avatarURL = incoming.avatarURL }
            if friends[idx].githubHandle == nil { friends[idx].githubHandle = incoming.githubHandle }
            if friends[idx].xHandle == nil { friends[idx].xHandle = incoming.xHandle }
            if friends[idx].steamID == nil { friends[idx].steamID = incoming.steamID }
            if friends[idx].playableURL == nil {
                friends[idx].playableURL = incoming.playableURL
                friends[idx].playableTitle = incoming.playableTitle
            }
            friends[idx].isLiveDiscovered = true
            for tag in incoming.sourcePlatforms where !friends[idx].sourcePlatforms.contains(tag) {
                friends[idx].sourcePlatforms.append(tag)
            }
        } else {
            friends.insert(incoming, at: 0)
        }
        if persist {
            persistSocialGraph()
        }
    }

    private func findMatchingFriendIndex(github: String?, x: String?, steam: String?, name: String) -> Int? {
        friends.firstIndex { f in
            (github != nil && f.githubHandle?.lowercased() == github?.lowercased()) ||
            (x != nil && f.xHandle?.lowercased() == x?.lowercased()) ||
            (steam != nil && f.steamID == steam) ||
            f.name.lowercased() == name.lowercased()
        }
    }

    // MARK: - `capslock://` Invite Links (Human + Federated AI Agent)

    func myShiftInviteLink() -> String {
        let gh = socialProfile(for: .github)?.externalID
        let x = socialProfile(for: .x)?.externalID
        let steam = socialProfile(for: .steam)?.externalID
        let displayName = socialProfile(for: .github)?.displayName
            ?? socialProfile(for: .steam)?.displayName
            ?? NSFullUserName()
        let primaryAgent = ownAgents.first?.handle ?? "@you/claude"
        return socialPersistence.makeInviteLink(
            name: displayName,
            githubHandle: gh,
            xHandle: x,
            steamID: steam,
            agentHandle: primaryAgent,
            activeWorld: activeLiveSession.isConnectedLive ? activeLiveSession.title : nil
        )
    }

    func copyMyShiftInviteLink() {
        let link = myShiftInviteLink()
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(link, forType: .string)
        postBanner("Copied CAPSLOCK Invite Link (Human + Agent): \(link)")
    }

    func handleIncomingShiftURL(_ url: URL) {
        if handleSteamSignInLink(url) { return }
        if handleGameLink(url) { return }
        importShiftInviteLink(url.absoluteString)
    }

    func importShiftInviteLink(_ raw: String) {
        guard let parsed = socialPersistence.parseInviteLink(raw) else {
            postBanner("Invalid link — expected capslock://friend?name=...&gh=...&x=...")
            return
        }
        mergeLiveFriendIntoRoster(parsed.friend, persist: true)

        // Automatically wire their federated AI agent into the Mesh if included in the invite
        if let agentHandle = parsed.agentHandle,
           !agents.contains(where: { $0.handle.lowercased() == agentHandle.lowercased() }) {
            let newAgent = AIAgent(
                id: "ext-\(parsed.friend.id)",
                handle: agentHandle,
                name: "\(parsed.friend.name)'s Agent",
                ownerName: parsed.friend.name,
                isExternalFriendAgent: true,
                vendor: .claude,
                role: "Federated Friend Agent via CAPSLOCK Invite",
                surface: parsed.friend.surface,
                protocolTag: "A2A / CAPSLOCK",
                permission: .proposeApproval,
                status: .ready,
                progress: 0,
                currentTask: "Connected via \(parsed.friend.name)'s capslock:// invite",
                pendingActionTitle: nil,
                inParty: true,
                endpoint: "capslock://mesh/\(parsed.friend.id)"
            )
            agents.append(newAgent)
        }

        selectedTab = .squad
        recomputeRecommendations()
        postBanner("Connected \(parsed.friend.name) + federated agent via capslock:// invite")
        logTimeline(kind: .system, title: "Accepted CAPSLOCK Invite", detail: parsed.friend.name)
    }

    // MARK: - Discord Rich Presence Broadcast

    func toggleDiscordRPC() {
        discordRPCEnabled.toggle()
        persistSocialGraph()
        if discordRPCEnabled {
            broadcastDiscordPresence(title: activeLiveSession.title, surfaceLabel: effectiveSurface.displayName)
        }
        postBanner(discordRPCEnabled ? "Discord Rich Presence enabled" : "Discord Rich Presence paused")
    }

    func broadcastDiscordPresence(title: String, surfaceLabel: String) {
        guard discordRPCEnabled else { return }
        let service = discordRPCService
        Task.detached(priority: .utility) {
            let ok = service.pushActivity(
                details: "Playing \(title)",
                state: "via CAPSLOCK · \(surfaceLabel)"
            )
            await MainActor.run {
                self.isDiscordRPCConnected = ok || service.isDiscordIPCAvailable
            }
        }
    }

    // MARK: - Inject Friends' Playable Links directly into Play Library

    func injectFriendPlayableWorlds() {
        let friendPlayables: [(id: String, name: String, title: String, url: String)] =
            friends.compactMap { f in
                guard let url = f.playableURL, let title = f.playableTitle else { return nil }
                return ("friend-world-\(f.id)", f.name, title, url)
            } + discoveredCandidates.compactMap { c in
                guard let url = c.playableURL, let title = c.playableTitle else { return nil }
                return ("friend-world-\(c.id)", c.name, title, url)
            }

        for item in friendPlayables {
            guard !playableWebEntries.contains(where: { $0.id == item.id }) else { continue }
            let platform: WebGamePlatform
            let lower = item.url.lowercased()
            if lower.contains("clay.") { platform = .clay }
            else if lower.contains("spawn.") { platform = .spawn }
            else if lower.contains("opengame") { platform = .opengame }
            else if lower.contains("astrocade") { platform = .astrocade }
            else if lower.contains("remix") { platform = .remix }
            else if lower.contains("meshy.land") { platform = .meshy }
            else { platform = .spawn }

            playableWebEntries.insert(
                PlayableWebEntry(
                    id: item.id,
                    title: item.title,
                    subtitle: "Built by \(item.name) (GitHub/X Mutual) · Playable link",
                    platform: platform,
                    genre: "Friend Build",
                    urlString: item.url,
                    hasDailySeed: false,
                    activePlayers: 1,
                    isUserPinned: false,
                    tags: ["friend-build", "social", "indie"],
                    sessionMinutes: 8,
                    juiceScore: 90,
                    artworkName: "clay_shader",
                    thumbnailURL: nil
                ),
                at: 0
            )
        }
    }

    func persistSocialGraph() {
        let liveFriends = friends.filter(\.isLiveDiscovered)
        let snapshot = SocialGraphSnapshot(
            accounts: socialAccounts,
            liveFriends: liveFriends,
            discoveredCandidates: discoveredCandidates,
            discordRPCEnabled: discordRPCEnabled,
            lastSyncAt: socialLastSyncAt
        )
        socialPersistence.save(snapshot)
    }
}
