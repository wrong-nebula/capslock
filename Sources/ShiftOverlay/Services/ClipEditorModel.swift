@preconcurrency import AVFoundation
import AppKit
import Observation

/// Playback, trimming and framing for one clip.
@MainActor
@Observable
final class ClipEditorModel {
    enum Framing: String, CaseIterable, Identifiable {
        case original = "Original"
        case crop = "Upright crop"
        case whole = "Upright full"
        var id: String { rawValue }
    }

    static let shortestClip: Double = 1

    let url: URL
    let player: AVPlayer
    private(set) var duration: Double = 0
    private(set) var isUpright = false
    private(set) var frames: [NSImage] = []
    private(set) var isPlaying = false
    private(set) var failed = false
    private(set) var start: Double = 0
    private(set) var end: Double = 0
    var framing: Framing = .original
    var position: Double = 0.5
    private(set) var hasVoice = false
    var includeVoice = true { didSet { applyVoice() } }

    @ObservationIgnored private var timeObserver: Any?
    @ObservationIgnored private var soundIDs: (mixed: CMPersistentTrackID, gameOnly: CMPersistentTrackID)?

    init(url: URL) {
        self.url = url
        player = AVPlayer(url: url)
        player.actionAtItemEnd = .pause
    }

    var shape: ClipShape {
        switch framing {
        case .original: .original
        case .crop: .uprightCrop(position: position)
        case .whole: .uprightWhole
        }
    }

    var length: Double { end - start }

    func load() async {
        let asset = AVURLAsset(url: url)
        do {
            duration = try await asset.load(.duration).seconds
            if let track = try await asset.loadTracks(withMediaType: .video).first {
                let (size, transform) = try await track.load(.naturalSize, .preferredTransform)
                let shown = CGRect(origin: .zero, size: size).applying(transform)
                isUpright = shown.height > shown.width
            } else {
                failed = true
            }
        } catch {
            failed = true
        }
        guard !failed, duration > 0 else {
            failed = true
            return
        }
        end = duration
        await loadVoice(from: asset)
        watchTime()

        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width: 160, height: 160)
        let times = (0..<8).map { CMTime(seconds: duration * (Double($0) + 0.5) / 8, preferredTimescale: 600) }
        for await result in generator.images(for: times) {
            guard !Task.isCancelled else { return }
            if let image = try? result.image { frames.append(NSImage(cgImage: image, size: .zero)) }
        }
    }

    /// Plays both soundtracks with one silenced, so the switch is heard at once while the clip runs.
    private func loadVoice(from asset: AVURLAsset) async {
        guard let voice = try? await ClipVoiceTracks.find(in: asset),
              let movie = try? await ClipExportService.movie(of: asset, sound: [voice.mixed, voice.gameOnly]) else { return }
        let sound = movie.tracks(withMediaType: .audio)
        guard sound.count == 2, !Task.isCancelled else { return }
        soundIDs = (sound[0].trackID, sound[1].trackID)
        player.replaceCurrentItem(with: AVPlayerItem(asset: movie))
        hasVoice = true
        applyVoice()
        await applyFraming()
    }

    private func applyVoice() {
        guard let soundIDs, let item = player.currentItem else { return }
        let mix = AVMutableAudioMix()
        mix.inputParameters = [(soundIDs.mixed, includeVoice), (soundIDs.gameOnly, !includeVoice)].map { id, on in
            let part = AVMutableAudioMixInputParameters()
            part.trackID = id
            part.setVolume(on ? 1 : 0, at: .zero)
            return part
        }
        item.audioMix = mix
    }

    func applyFraming() async {
        guard !failed, let item = player.currentItem else { return }
        // Dragging the position slider asks for this many times a second. Only the last one matters.
        try? await Task.sleep(for: .milliseconds(60))
        guard !Task.isCancelled else { return }
        let composition = try? await ClipExportService.composition(for: item.asset, shape: shape)
        guard !Task.isCancelled else { return }
        item.videoComposition = composition
    }

    func setStart(_ value: Double) {
        start = min(max(0, value), max(0, end - Self.shortestClip))
        seek(to: start)
    }

    func setEnd(_ value: Double) {
        end = max(min(duration, value), min(duration, start + Self.shortestClip))
        pause()
        seek(to: end)
    }

    func togglePlay() {
        if isPlaying {
            pause()
        } else {
            let now = player.currentTime().seconds
            if now < start || now >= end - 0.05 { seek(to: start) }
            player.play()
            isPlaying = true
        }
    }

    func pause() {
        player.pause()
        isPlaying = false
    }

    func close() {
        pause()
        if let timeObserver { player.removeTimeObserver(timeObserver) }
        timeObserver = nil
        player.replaceCurrentItem(with: nil)
    }

    private func seek(to seconds: Double) {
        player.seek(to: CMTime(seconds: seconds, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
    }

    private func watchTime() {
        timeObserver = player.addPeriodicTimeObserver(
            forInterval: CMTime(value: 1, timescale: 30), queue: .main
        ) { [weak self] time in
            MainActor.assumeIsolated {
                guard let self, self.isPlaying, time.seconds >= self.end - 0.03 else { return }
                self.seek(to: self.start)
                self.player.play()
            }
        }
    }
}
