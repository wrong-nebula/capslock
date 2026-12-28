import AVFoundation
import CoreImage
import Foundation

/// How a clip is framed when it is exported.
enum ClipShape: Equatable, Sendable {
    case original
    /// 9:16, filled by cropping the sides. `position` runs from 0 (left) to 1 (right).
    case uprightCrop(position: Double)
    /// 9:16 with the whole picture in the middle over a blurred copy of itself.
    case uprightWhole

    static let uprightSize = CGSize(width: 1080, height: 1920)
}

/// The two soundtracks of a clip that was recorded with party voice.
struct ClipVoiceTracks: @unchecked Sendable {
    let mixed: AVAssetTrack
    let gameOnly: AVAssetTrack

    /// `nil` when the clip has no voices to take out, or was not made by CAPSLOCK.
    static func find(in asset: AVURLAsset) async throws -> ClipVoiceTracks? {
        guard asset.url.lastPathComponent.hasPrefix("capslock-") else { return nil }
        let tracks = try await asset.loadTracks(withMediaType: .audio)
        guard tracks.count == 2 else { return nil }
        let on = [try await tracks[0].load(.isEnabled), try await tracks[1].load(.isEnabled)]
        return on == [true, false] ? ClipVoiceTracks(mixed: tracks[0], gameOnly: tracks[1]) : nil
    }
}

struct ClipExportService: Sendable {
    /// The clip's picture with the given soundtracks, and nothing else from the file.
    static func movie(of asset: AVAsset, sound: [AVAssetTrack]) async throws -> AVMutableComposition {
        let movie = AVMutableComposition()
        let range = CMTimeRange(start: .zero, duration: try await asset.load(.duration))
        for track in try await asset.loadTracks(withMediaType: .video) + sound {
            guard let copy = movie.addMutableTrack(withMediaType: track.mediaType, preferredTrackID: kCMPersistentTrackID_Invalid) else {
                throw ClipError.writeFailed("the clip could not be read")
            }
            try copy.insertTimeRange(range, of: track, at: .zero)
            if track.mediaType == .video { copy.preferredTransform = try await track.load(.preferredTransform) }
        }
        return movie
    }

    /// Used for both the preview and the export, so what you see is what you get.
    static func composition(for asset: AVAsset, shape: ClipShape) async throws -> AVVideoComposition? {
        guard shape != .original else { return nil }
        let size = ClipShape.uprightSize
        let composition = try await AVMutableVideoComposition.videoComposition(with: asset) { request in
            request.finish(with: frame(request.sourceImage, shape: shape, size: size), context: nil)
        }
        composition.renderSize = size
        composition.frameDuration = CMTime(value: 1, timescale: 60)
        return composition
    }

    static func frame(_ source: CIImage, shape: ClipShape, size: CGSize) -> CIImage {
        let canvas = CGRect(origin: .zero, size: size)
        let image = source.transformed(by: .init(translationX: -source.extent.minX, y: -source.extent.minY))
        let fill = max(size.width / image.extent.width, size.height / image.extent.height)

        func filled(position: Double) -> CIImage {
            let scaled = image.transformed(by: .init(scaleX: fill, y: fill))
            let x = -(scaled.extent.width - size.width) * min(1, max(0, position))
            let y = -(scaled.extent.height - size.height) / 2
            return scaled.transformed(by: .init(translationX: x, y: y)).cropped(to: canvas)
        }

        switch shape {
        case .original:
            return source
        case .uprightCrop(let position):
            return filled(position: position)
        case .uprightWhole:
            let fit = min(size.width / image.extent.width, size.height / image.extent.height)
            let whole = image.transformed(by: .init(scaleX: fit, y: fit))
            let centred = whole.transformed(by: .init(
                translationX: (size.width - whole.extent.width) / 2,
                y: (size.height - whole.extent.height) / 2
            ))
            let backdrop = filled(position: 0.5).clampedToExtent()
                .applyingGaussianBlur(sigma: 40)
                .applyingFilter("CIColorControls", parameters: [kCIInputBrightnessKey: -0.12])
                .cropped(to: canvas)
            return centred.composited(over: backdrop)
        }
    }

    static func export(_ source: URL, from start: Double, to end: Double, shape: ClipShape, includeVoice: Bool = true, destination: URL) async throws {
        let file = AVURLAsset(url: source)
        var asset: AVAsset = file
        if let voice = try await ClipVoiceTracks.find(in: file) {
            // Copy only the chosen soundtrack, so a clip without voices does not carry them along unheard.
            asset = try await movie(of: file, sound: [includeVoice ? voice.mixed : voice.gameOnly])
        }
        guard end > start, let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetHighestQuality) else {
            throw ClipError.writeFailed("the clip could not be read")
        }
        session.timeRange = CMTimeRange(
            start: CMTime(seconds: start, preferredTimescale: 600),
            end: CMTime(seconds: end, preferredTimescale: 600)
        )
        session.shouldOptimizeForNetworkUse = true
        session.videoComposition = try await composition(for: asset, shape: shape)
        do {
            try await session.export(to: destination, as: .mp4)
        } catch {
            try? FileManager.default.removeItem(at: destination)
            throw ClipError.writeFailed(error.localizedDescription)
        }
    }
}
