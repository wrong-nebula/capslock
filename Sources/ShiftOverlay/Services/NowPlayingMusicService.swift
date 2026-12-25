import AppKit
import Foundation

struct NowPlayingTrack: Equatable, Sendable {
    let appName: String // "Spotify" or "Apple Music"
    let title: String
    let artist: String
    let isPlaying: Bool

    var compactLabel: String {
        artist.isEmpty ? title : "\(title) · \(artist)"
    }
}

/// Zero-OAuth local Spotify & Apple Music bridge via AppleScript.
/// Only queries an app when `NSWorkspace` confirms it is already running (never launches closed apps).
struct NowPlayingMusicService: Sendable {
    enum PlayerApp: String, Sendable {
        case spotify = "Spotify"
        case appleMusic = "Music"

        var bundleID: String {
            switch self {
            case .spotify: "com.spotify.client"
            case .appleMusic: "com.apple.Music"
            }
        }

        var displayName: String {
            switch self {
            case .spotify: "Spotify"
            case .appleMusic: "Apple Music"
            }
        }
    }

    func activeRunningPlayer() -> PlayerApp? {
        let running = Set(NSWorkspace.shared.runningApplications.compactMap(\.bundleIdentifier))
        if running.contains(PlayerApp.spotify.bundleID) { return .spotify }
        if running.contains(PlayerApp.appleMusic.bundleID) { return .appleMusic }
        return nil
    }

    func pollNowPlaying() -> NowPlayingTrack? {
        guard let player = activeRunningPlayer() else { return nil }
        let script: String
        switch player {
        case .spotify:
            script = """
            tell application "Spotify"
                if player state is playing or player state is paused then
                    set st to (player state as string)
                    set nm to name of current track
                    set ar to artist of current track
                    return st & "|||" & nm & "|||" & ar
                end if
            end tell
            """
        case .appleMusic:
            script = """
            tell application "Music"
                if player state is playing or player state is paused then
                    set st to (player state as string)
                    set nm to name of current track
                    set ar to artist of current track
                    return st & "|||" & nm & "|||" & ar
                end if
            end tell
            """
        }

        guard let out = runAppleScript(script) else { return nil }
        let parts = out.components(separatedBy: "|||")
        guard parts.count >= 2 else { return nil }
        let state = parts[0].lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        let title = parts[1].trimmingCharacters(in: .whitespacesAndNewlines)
        let artist = parts.count >= 3 ? parts[2].trimmingCharacters(in: .whitespacesAndNewlines) : ""
        guard !title.isEmpty else { return nil }

        return NowPlayingTrack(
            appName: player.displayName,
            title: title,
            artist: artist,
            isPlaying: state == "playing"
        )
    }

    @discardableResult
    func togglePlayPause() -> Bool {
        guard let player = activeRunningPlayer() else { return false }
        let cmd = player == .spotify
            ? "tell application \"Spotify\" to playpause"
            : "tell application \"Music\" to playpause"
        return runAppleScript(cmd) != nil
    }

    @discardableResult
    func nextTrack() -> Bool {
        guard let player = activeRunningPlayer() else { return false }
        let cmd = player == .spotify
            ? "tell application \"Spotify\" to next track"
            : "tell application \"Music\" to next track"
        return runAppleScript(cmd) != nil
    }

    @discardableResult
    func previousTrack() -> Bool {
        guard let player = activeRunningPlayer() else { return false }
        let cmd = player == .spotify
            ? "tell application \"Spotify\" to previous track"
            : "tell application \"Music\" to previous track"
        return runAppleScript(cmd) != nil
    }

    @discardableResult
    func pauseIfPlaying() -> Bool {
        guard let player = activeRunningPlayer() else { return false }
        let cmd = player == .spotify
            ? "tell application \"Spotify\" to pause"
            : "tell application \"Music\" to pause"
        return runAppleScript(cmd) != nil
    }

    private func runAppleScript(_ source: String) -> String? {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
        proc.arguments = ["-e", source]
        let pipe = Pipe()
        proc.standardOutput = pipe
        proc.standardError = Pipe()
        do {
            try proc.run()
            proc.waitUntilExit()
            guard proc.terminationStatus == 0 else { return nil }
            let data = pipe.fileHandleForReading.readDataToEndOfFile()
            return String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines)
        } catch {
            return nil
        }
    }
}
