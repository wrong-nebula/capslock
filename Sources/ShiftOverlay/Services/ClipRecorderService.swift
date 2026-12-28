import AppKit
import CoreMedia
import Foundation
@preconcurrency import ScreenCaptureKit

enum ClipRecorderState: Equatable, Sendable {
    case off
    case needsPermission
    case waitingForGame
    case looking(String)
    case recording(String)
    case notFound(String)
    /// The game opened as a normal browser tab, which is not recorded.
    case needsAppWindow(String)
}

/// Records the running game's window into a `ClipBuffer`. Only that one window and its app's sound,
/// never the whole screen. Party voice comes from the party call itself and is kept apart from the game.
@MainActor
final class ClipRecorderService {
    private(set) var state: ClipRecorderState = .off {
        didSet { if state != oldValue { onStateChanged?(state) } }
    }
    var onStateChanged: ((ClipRecorderState) -> Void)?

    /// The game the buffer belongs to. Kept for a short while after it closes so the ending can still be saved.
    private(set) var game: ClipGame?

    private let buffer = ClipBuffer()
    private var stream: SCStream?
    private var output: StreamOutput?
    private var searchTask: Task<Void, Never>?
    private var windowWatch: Task<Void, Never>?
    private var enabled = false
    /// When the window closed, so a late save does not end on a frozen picture.
    private var endedAt: CMTime?

    var hasPermission: Bool { CGPreflightScreenCaptureAccess() }

    // MARK: - On and off

    func enable() {
        enabled = true
        guard hasPermission else {
            CGRequestScreenCaptureAccess()
            state = .needsPermission
            return
        }
        if case .recording = state { return }
        state = .waitingForGame
    }

    func disable() {
        enabled = false
        searchTask?.cancel()
        endStream()
        buffer.reset()
        game = nil
        state = .off
    }

    // MARK: - Following a game

    static func openBrowserWindowIDs() -> Set<CGWindowID> {
        let browserPIDs = Set(NSWorkspace.shared.runningApplications
            .filter { ClipWindowPicker.browserIDs.contains($0.bundleIdentifier ?? "") }
            .map(\.processIdentifier))
        let list = CGWindowListCopyWindowInfo([.excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        return Set(list.compactMap { info in
            guard let pid = info[kCGWindowOwnerPID as String] as? pid_t, browserPIDs.contains(pid) else { return nil }
            return info[kCGWindowNumber as String] as? CGWindowID
        })
    }

    func follow(_ newGame: ClipGame) {
        guard enabled else { return }
        guard hasPermission else {
            state = .needsPermission
            return
        }
        searchTask?.cancel()
        endStream()
        buffer.reset()
        endedAt = nil
        game = newGame
        search(for: newGame, seconds: 60)
    }

    func skipTabGame(title: String) {
        guard enabled, hasPermission else { return }
        searchTask?.cancel()
        endStream()
        buffer.reset()
        game = nil
        state = .needsAppWindow(title)
    }

    private func search(for game: ClipGame, seconds: Int) {
        state = .looking(game.title)
        searchTask?.cancel()
        searchTask = Task { [weak self] in
            for _ in 0..<seconds {
                guard let self, !Task.isCancelled else { return }
                if await self.tryStart(game) { return }
                try? await Task.sleep(for: .seconds(1))
            }
            guard let self, !Task.isCancelled, self.game == game else { return }
            self.buffer.reset()
            self.state = .notFound(game.title)
        }
    }

    private func tryStart(_ game: ClipGame) async -> Bool {
        guard let content = try? await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true) else {
            return false
        }
        let windows = content.windows.filter { $0.windowLayer == 0 }
        let choices = windows.map {
            ClipWindow(
                id: $0.windowID,
                bundleID: $0.owningApplication?.bundleIdentifier ?? "",
                appName: $0.owningApplication?.applicationName ?? "",
                title: $0.title ?? "",
                size: $0.frame.size
            )
        }
        guard let choice = ClipWindowPicker.pick(for: game, from: choices),
              let window = windows.first(where: { $0.windowID == choice.id }) else { return false }

        let filter = SCContentFilter(desktopIndependentWindow: window)
        let size = ClipWindowPicker.videoSize(for: window.frame.size, scale: CGFloat(filter.pointPixelScale))
        let config = SCStreamConfiguration()
        config.width = size.width
        config.height = size.height
        config.scalesToFit = true
        config.ignoreShadowsSingleWindow = true
        config.showsCursor = true
        config.minimumFrameInterval = CMTime(value: 1, timescale: 60)
        config.queueDepth = 6
        config.pixelFormat = kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange
        config.colorSpaceName = CGColorSpace.itur_709
        config.colorMatrix = CGDisplayStream.yCbCrMatrix_ITU_R_709_2
        config.capturesAudio = true
        config.excludesCurrentProcessAudio = true
        config.sampleRate = 48_000
        config.channelCount = 2

        let output = StreamOutput(buffer: buffer) { [weak self] stopped in
            Task { @MainActor in self?.streamStopped(stopped) }
        }
        let stream = SCStream(filter: filter, configuration: config, delegate: output)
        do {
            try stream.addStreamOutput(output, type: .screen, sampleHandlerQueue: output.queue)
            try stream.addStreamOutput(output, type: .audio, sampleHandlerQueue: output.queue)
            try await stream.startCapture()
        } catch {
            return false
        }
        guard enabled, !Task.isCancelled, self.game == game else {
            try? await stream.stopCapture()
            return true
        }
        self.stream = stream
        self.output = output
        endedAt = nil
        state = .recording(game.title)
        watchWindow(choice.id, of: stream)
        return true
    }

    /// macOS does not always say that a recorded window has closed, so check that it still exists.
    private func watchWindow(_ id: CGWindowID, of stream: SCStream) {
        windowWatch?.cancel()
        windowWatch = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(2))
                guard !Task.isCancelled else { return }
                let found = CGWindowListCopyWindowInfo(.optionIncludingWindow, id) as? [[String: Any]] ?? []
                guard found.isEmpty else { continue }
                try? await stream.stopCapture()
                self?.streamStopped(ObjectIdentifier(stream))
                return
            }
        }
    }

    /// The window closed, or macOS stopped the capture. Some games replace their window when they go
    /// full screen, so look again for a moment before giving up.
    private func streamStopped(_ stopped: ObjectIdentifier) {
        guard let stream, ObjectIdentifier(stream) == stopped else { return }
        windowWatch?.cancel()
        self.stream = nil
        output = nil
        endedAt = CMClockGetTime(CMClockGetHostTimeClock())
        guard enabled, let game else { return }
        guard hasPermission else {
            state = .needsPermission
            return
        }
        state = .looking(game.title)
        searchTask?.cancel()
        searchTask = Task { [weak self] in
            for _ in 0..<20 {
                guard let self, !Task.isCancelled else { return }
                if await self.tryStart(game) { return }
                try? await Task.sleep(for: .seconds(1))
            }
            guard let self, !Task.isCancelled, self.game == game else { return }
            self.buffer.reset()
            self.game = nil
            self.state = .waitingForGame
        }
    }

    private func endStream() {
        windowWatch?.cancel()
        guard let old = stream else { return }
        stream = nil
        output = nil
        Task { try? await old.stopCapture() }
    }

    func appendVoice(_ chunk: ClipVoiceChunk) {
        guard stream != nil else { return }
        buffer.appendVoice(chunk)
    }

    // MARK: - Saving

    func save(to url: URL) async throws -> Double {
        guard game != nil else { throw ClipError.nothingRecorded }
        return try await buffer.save(to: url, now: endedAt ?? CMClockGetTime(CMClockGetHostTimeClock()))
    }
}

/// Receives frames on its own queue so the game and the interface never wait for encoding.
private final class StreamOutput: NSObject, SCStreamOutput, SCStreamDelegate, @unchecked Sendable {
    let queue = DispatchQueue(label: "gg.capslock.clip.capture", qos: .userInitiated)
    private let buffer: ClipBuffer
    private let onStop: @Sendable (ObjectIdentifier) -> Void

    init(buffer: ClipBuffer, onStop: @escaping @Sendable (ObjectIdentifier) -> Void) {
        self.buffer = buffer
        self.onStop = onStop
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer sample: CMSampleBuffer, of type: SCStreamOutputType) {
        guard sample.isValid else { return }
        switch type {
        case .screen:
            guard let info = (CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]])?.first,
                  let raw = info[.status] as? Int, SCFrameStatus(rawValue: raw) == .complete,
                  let pixels = CMSampleBufferGetImageBuffer(sample) else { return }
            try? buffer.appendVideo(pixels, at: CMSampleBufferGetPresentationTimeStamp(sample))
        case .audio:
            buffer.appendAudio(sample)
        default:
            break
        }
    }

    func stream(_ stream: SCStream, didStopWithError error: any Error) {
        onStop(ObjectIdentifier(stream))
    }
}
