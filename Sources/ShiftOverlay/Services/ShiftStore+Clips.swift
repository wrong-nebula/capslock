import AppKit
import Foundation

extension ShiftStore {
    private static let clipsDefaultsKey = "gg.capslock.overlay.clips"
    static let screenRecordingHint = "Allow Screen Recording for CAPSLOCK, then reopen it"

    /// Turns clips back on at launch if they were on before.
    func restoreClipSetting() {
        clipRecorder.onStateChanged = { [weak self] state in
            self?.clipState = state
            if case .recording = state {
                self?.partyVoiceService.setClipTap(true)
            } else {
                self?.partyVoiceService.setClipTap(false)
            }
        }
        partyVoiceService.onClipVoice = { [weak self] in self?.clipRecorder.appendVoice($0) }
        guard UserDefaults.standard.bool(forKey: Self.clipsDefaultsKey) else { return }
        turnClips(on: true)
    }

    func setClipsEnabled(_ enabled: Bool) {
        UserDefaults.standard.set(enabled, forKey: Self.clipsDefaultsKey)
        turnClips(on: enabled)
        if !enabled {
            postBanner("Clips are off")
        } else if clipState == .needsPermission {
            postBanner(Self.screenRecordingHint)
        } else {
            postBanner("Clips are on. They start with the next game you open")
        }
    }

    private func turnClips(on enabled: Bool) {
        clipsEnabled = enabled
        activeClipShortcut = onClipsEnabledChanged?(enabled)
        if enabled {
            clipRecorder.enable()
        } else {
            clipRecorder.disable()
        }
    }

    func openScreenRecordingSettings() {
        guard let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture") else { return }
        NSWorkspace.shared.open(url)
    }

    func followGameForClips(gameID: String, title: String, filePath: String?, isWeb: Bool) {
        guard clipsEnabled else { return }
        if isWeb {
            guard webAppModeEnabled, stats(for: gameID).preferAppWindow, !availableBrowsers.isEmpty else {
                clipRecorder.skipTabGame(title: title)
                return
            }
        }
        clipRecorder.follow(ClipGame(
            id: gameID,
            title: title,
            bundleID: filePath.flatMap { $0.hasSuffix(".app") ? Bundle(path: $0)?.bundleIdentifier : nil },
            isWeb: isWeb,
            launchedAt: Date(),
            windowsBeforeLaunch: isWeb ? ClipRecorderService.openBrowserWindowIDs() : []
        ))
        if clipState == .needsPermission { postBanner("Not recording. \(Self.screenRecordingHint)") }
    }

    /// Saves the last 30 seconds. A sound confirms it, because the player is usually looking at the game.
    func saveClip() {
        guard clipsEnabled, !isSavingClip else { return }
        guard let game = clipRecorder.game else {
            AlertSound.failed.play()
            postBanner(clipState == .needsPermission ? Self.screenRecordingHint : "No game is being recorded")
            return
        }
        isSavingClip = true
        let url = mediaGallery.newClipURL(for: game.id)
        Task {
            defer { self.isSavingClip = false }
            do {
                let seconds = try await self.clipRecorder.save(to: url)
                AlertSound.saved.play()
                self.postBanner("Saved the last \(Int(seconds.rounded())) seconds of \(game.title)")
                self.logTimeline(kind: .system, title: "Saved Clip", detail: game.title)
                self.refreshSelectedCaptures(for: game.id)
            } catch {
                AlertSound.failed.play()
                self.postBanner(error.localizedDescription)
            }
        }
    }

    func exportClip(_ item: CapturedMediaItem, for gameID: String, from start: Double, to end: Double, shape: ClipShape, includeVoice: Bool) async -> Bool {
        let destination = mediaGallery.newClipURL(for: gameID, suffix: shape == .original ? "trim" : "short")
        do {
            try FileManager.default.createDirectory(at: destination.deletingLastPathComponent(), withIntermediateDirectories: true)
            try await ClipExportService.export(
                URL(fileURLWithPath: item.filePath), from: start, to: end, shape: shape, includeVoice: includeVoice, destination: destination
            )
            postBanner("Saved \(destination.lastPathComponent)")
            refreshSelectedCaptures(for: gameID)
            return true
        } catch {
            postBanner(error.localizedDescription)
            return false
        }
    }

    private func refreshSelectedCaptures(for gameID: String) {
        guard let detail = selectedGameDetail, detail.id == gameID else { return }
        refreshCaptures(for: detail)
    }

    /// One short line for the settings and the game panel.
    var clipStatusText: String {
        let key = activeClipShortcut?.displayString
        switch clipState {
        case .off: return "Off. Nothing is recorded"
        case .needsPermission: return "Needs Screen Recording permission. Allow it, then reopen CAPSLOCK"
        case .waitingForGame: return "Ready. Starts with the next game you open"
        case .looking(let title): return "Looking for the \(title) window"
        case .recording(let title): return "Recording \(title)." + (key.map { " Press \($0) to save" } ?? "")
        case .notFound(let title): return "Could not find the \(title) window"
        case .needsAppWindow(let title): return "\(title) opened as a browser tab. Turn on Chrome App Mode to record it"
        }
    }
}
