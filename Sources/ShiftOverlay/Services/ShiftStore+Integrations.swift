import AppKit
import Foundation

extension ShiftStore {
    func setupExtendedIntegrations() {
        let audio = audioDeviceService
        Task {
            let audioSnapshot = await Task.detached(priority: .utility) {
                (
                    audio.listDevices(),
                    audio.defaultDeviceUID(isInput: false),
                    audio.defaultDeviceUID(isInput: true)
                )
            }.value
            self.availableAudioDevices = audioSnapshot.0
            self.activeAudioOutputUID = audioSnapshot.1
            self.activeAudioInputUID = audioSnapshot.2
        }
        // Defer remote web-feed fetch slightly so startup stays 0-network / instant
        Task {
            try? await Task.sleep(for: .seconds(1.5))
            guard !Task.isCancelled else { return }
            self.refreshPlayableDiscoveryFeeds()
        }
    }

    // MARK: - 7. Spotify & Apple Music Live Bridge

    func refreshNowPlayingMusic() {
        let service = musicService
        Task {
            let track = await Task.detached(priority: .utility) {
                service.pollNowPlaying()
            }.value
            if self.nowPlayingTrack != track {
                self.nowPlayingTrack = track
                self.onHUDSettingsChanged?()
            }
        }
    }

    func toggleMusicPlayPause() {
        let service = musicService
        Task {
            let ok = await Task.detached(priority: .userInitiated) { service.togglePlayPause() }.value
            if ok {
                try? await Task.sleep(for: .milliseconds(250))
                self.refreshNowPlayingMusic()
                self.postBanner("Toggled \(self.nowPlayingTrack?.appName ?? "Music") playback")
            } else {
                self.postBanner("Open Spotify or Apple Music to control playback")
            }
        }
    }

    func nextMusicTrack() {
        let service = musicService
        Task {
            let ok = await Task.detached(priority: .userInitiated) { service.nextTrack() }.value
            if ok {
                try? await Task.sleep(for: .milliseconds(300))
                self.refreshNowPlayingMusic()
                self.postBanner("Skipped to next track")
            }
        }
    }

    func previousMusicTrack() {
        let service = musicService
        Task {
            let ok = await Task.detached(priority: .userInitiated) { service.previousTrack() }.value
            if ok {
                try? await Task.sleep(for: .milliseconds(300))
                self.refreshNowPlayingMusic()
                self.postBanner("Previous track")
            }
        }
    }

    // MARK: - 8. macOS CoreAudio Output & Mic Switcher

    func refreshAudioDevices() {
        availableAudioDevices = audioDeviceService.listDevices()
        activeAudioOutputUID = audioDeviceService.defaultDeviceUID(isInput: false)
        activeAudioInputUID = audioDeviceService.defaultDeviceUID(isInput: true)
    }

    var audioOutputDevices: [AudioDeviceInfo] {
        availableAudioDevices.filter(\.isOutput)
    }

    var audioInputDevices: [AudioDeviceInfo] {
        availableAudioDevices.filter(\.isInput)
    }

    func audioDeviceName(forUID uid: String?) -> String? {
        guard let uid else { return nil }
        return availableAudioDevices.first(where: { $0.uid == uid })?.name
    }

    func selectAudioOutput(uid: String) {
        if audioDeviceService.setDefaultDevice(uid: uid, isInput: false) {
            activeAudioOutputUID = uid
            let name = audioDeviceName(forUID: uid) ?? "Output"
            postBanner("Audio Output → \(name)")
            logTimeline(kind: .system, title: "Audio Output Switched", detail: name)
        }
    }

    func selectAudioInput(uid: String) {
        if audioDeviceService.setDefaultDevice(uid: uid, isInput: true) {
            activeAudioInputUID = uid
            let name = audioDeviceName(forUID: uid) ?? "Microphone"
            postBanner("Audio Mic → \(name)")
            logTimeline(kind: .system, title: "Audio Mic Switched", detail: name)
        }
    }

    // MARK: - 9. Bluesky (ATProto — 100% Free Public Mutual Discovery + Share)

    func connectBluesky(handle rawHandle: String) {
        let normalized = blueskySocialService.normalizeHandle(rawHandle)
        guard !normalized.isEmpty else { return }
        isSyncingSocial = true
        Task {
            guard let profile = await self.blueskySocialService.fetchProfile(handle: normalized) else {
                self.isSyncingSocial = false
                self.postBanner("Bluesky profile '\(normalized)' not found — check handle (e.g. name.bsky.social)")
                return
            }

            self.socialAccounts[SocialProvider.bluesky.rawValue] = SocialAccountProfile(
                provider: .bluesky,
                handle: "@\(profile.handle)",
                displayName: profile.displayName,
                avatarURL: profile.avatarURL,
                externalID: profile.handle,
                authSource: "Public ATProto",
                connectedAt: Date()
            )

            let mutuals = await self.blueskySocialService.discoverMutuals(handle: profile.handle, limit: 16)
            self.mergeDiscoveredCandidatesFromSocial(mutuals)
            self.socialLastSyncAt = Date()
            self.persistSocialGraph()
            self.injectFriendPlayableWorlds()
            self.recomputeRecommendations()
            self.isSyncingSocial = false
            self.postBanner("Bluesky connected (@\(profile.handle)) · \(mutuals.count) mutuals discovered (free ATProto)")
            self.logTimeline(kind: .system, title: "Connected Bluesky @\(profile.handle)", detail: "\(mutuals.count) mutuals")
        }
    }

    func shareChallengeOnBluesky(gameTitle: String? = nil, score: Int? = nil, seed: String? = nil) {
        let title = gameTitle ?? activeLiveSession.title
        let bestScore = score ?? max(activeLiveSession.score, ghostRuns.first?.score ?? 1420)
        let activeSeed = seed ?? activeLiveSession.seed
        let invite = myShiftInviteLink()
        let text = "Beat my \(bestScore) pts run on \(title) (Seed #\(activeSeed)) in CAPSLOCK\nJoin my squad: \(invite)"

        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
        if let url = blueskySocialService.makeShareIntentURL(text: text) {
            NSWorkspace.shared.open(url)
            postBanner("Opened Bluesky composer for \(title)")
        }
    }

    // MARK: - 10. Real OBS WebSocket v5 + Twitch Live Status

    func saveOBSPassword(_ password: String) {
        let clean = password.trimmingCharacters(in: .whitespacesAndNewlines)
        if clean.isEmpty {
            _ = socialKeychain.delete(account: "obs_ws_password")
            postBanner("Cleared OBS WebSocket password")
        } else {
            _ = socialKeychain.save(secret: clean, account: "obs_ws_password")
            postBanner("Saved OBS WebSocket v5 password in macOS Keychain")
            refreshOBSScenes()
        }
    }

    func triggerOBSReplaySave() {
        let password = socialKeychain.load(account: "obs_ws_password")
        Task {
            let res = await self.obsWSService.saveReplayBuffer(password: password)
            self.obsWebSocketOnline = res.ok
            self.postBanner(res.message)
            if res.ok {
                self.logTimeline(kind: .system, title: "OBS Replay Saved", detail: res.message)
            }
        }
    }

    func startOBSReplayBuffer() {
        let password = socialKeychain.load(account: "obs_ws_password")
        Task {
            let res = await self.obsWSService.startReplayBuffer(password: password)
            self.obsWebSocketOnline = res.ok
            if res.ok {
                self.logTimeline(kind: .system, title: "OBS Replay Buffer Armed", detail: "WebSocket v5 :4455")
            }
        }
    }

    func refreshOBSScenes() {
        let password = socialKeychain.load(account: "obs_ws_password")
        Task {
            let res = await self.obsWSService.fetchSceneList(password: password)
            self.obsWebSocketOnline = res.ok
            if !res.scenes.isEmpty {
                self.obsScenes = res.scenes
            }
        }
    }

    func switchOBSScene(_ sceneName: String) {
        let password = socialKeychain.load(account: "obs_ws_password")
        Task {
            let res = await self.obsWSService.switchScene(named: sceneName, password: password)
            self.obsWebSocketOnline = res.ok
            self.postBanner(res.ok ? "OBS Scene → \(sceneName)" : res.message)
        }
    }

    func linkTwitchHandle(_ handle: String, forFriendID friendID: String) {
        let clean = handle
            .replacingOccurrences(of: "https://twitch.tv/", with: "")
            .replacingOccurrences(of: "https://www.twitch.tv/", with: "")
            .trimmingCharacters(in: CharacterSet(charactersIn: " @/\n\t"))
        guard let idx = friends.firstIndex(where: { $0.id == friendID }) else { return }
        friends[idx].twitchHandle = clean.isEmpty ? nil : clean
        persistSocialGraph()
        if !clean.isEmpty {
            refreshTwitchLiveStatuses()
            postBanner("Linked Twitch @\(clean) to \(friends[idx].name)")
        }
    }

    func refreshTwitchLiveStatuses() {
        let tracked = friends.compactMap { f -> (String, String)? in
            guard let tw = f.twitchHandle, !tw.isEmpty else { return nil }
            return (f.id, tw)
        }
        guard !tracked.isEmpty else { return }

        let service = twitchLiveService
        Task {
            for (friendID, handle) in tracked {
                let live = await service.checkIsLive(channel: handle)
                if let idx = self.friends.firstIndex(where: { $0.id == friendID }) {
                    self.friends[idx].isLiveOnTwitch = live
                }
            }
        }
    }
}
