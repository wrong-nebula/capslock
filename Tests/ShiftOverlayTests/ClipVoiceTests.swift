import AVFoundation
import CoreMedia
import Foundation
import Testing
@testable import ShiftOverlay

@Suite("Party voice in clips")
struct ClipVoiceTests {
    private static let game = 440.0, friend = 1_000.0

    private static func wave(_ hertz: Double, from start: Double, seconds: Double) -> [Float] {
        let count = Int((seconds * 48_000).rounded())
        return (0..<count).map { (n: Int) -> Float in
            let time: Double = start + Double(n) / 48_000
            return Float(sin(2 * Double.pi * hertz * time)) * 0.3
        }
    }

    /// Three seconds of a game with a 440 Hz hum. A friend talks (1000 Hz) from second 1 to second 2.
    private static func recorded(withFriend: Bool) throws -> ClipBuffer {
        let buffer = ClipBuffer(seconds: 3, framesPerSecond: 10)
        var pixels: CVPixelBuffer?
        CVPixelBufferCreate(nil, 320, 180, kCVPixelFormatType_32BGRA, [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &pixels)
        let format = AVAudioFormat(standardFormatWithSampleRate: 48_000, channels: 2)!
        for i in 0..<30 {
            let at = 700 + Double(i) / 10
            try buffer.appendVideo(pixels!, at: CMTime(seconds: at, preferredTimescale: 600))
            let samples = wave(game, from: at, seconds: 0.1)
            let pcm = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count))!
            pcm.frameLength = AVAudioFrameCount(samples.count)
            for channel in 0..<2 { for (n, value) in samples.enumerated() { pcm.floatChannelData![channel][n] = value } }
            buffer.appendAudio(ClipBuffer.sample(from: pcm, at: CMTime(seconds: at, preferredTimescale: 48_000))!)
            if withFriend, (10..<20).contains(i) {
                // Real voice arrives a hair early or late.
                let late = i % 2 == 0 ? 0.0015 : -0.0015
                buffer.appendVoice(ClipVoiceChunk(
                    start: CMTime(seconds: at + late, preferredTimescale: 48_000), samples: wave(friend, from: at, seconds: 0.1)))
            }
        }
        return buffer
    }

    private static func sound(_ track: AVAssetTrack, in asset: AVAsset) throws -> [Float] {
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
            AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMBitDepthKey: 32, AVLinearPCMIsFloatKey: true,
            AVLinearPCMIsNonInterleaved: false, AVLinearPCMIsBigEndianKey: false, AVNumberOfChannelsKey: 1, AVSampleRateKey: 48_000
        ])
        reader.add(output)
        reader.startReading()
        var all: [Float] = []
        while let sample = output.copyNextSampleBuffer(), let block = CMSampleBufferGetDataBuffer(sample) {
            var part = [Float](repeating: 0, count: CMBlockBufferGetDataLength(block) / 4)
            CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: part.count * 4, destination: &part)
            all += part
        }
        return all
    }

    /// How loud one pitch is between two moments.
    private static func level(_ hertz: Double, in samples: [Float], from: Double, to: Double) -> Double {
        let part = samples[min(samples.count, Int(from * 48_000))..<min(samples.count, Int(to * 48_000))]
        var re = 0.0, im = 0.0
        for (n, value) in part.enumerated() {
            let angle = 2 * .pi * hertz * Double(n) / 48_000
            re += Double(value) * cos(angle)
            im += Double(value) * sin(angle)
        }
        return 2 * (re * re + im * im).squareRoot() / Double(max(1, part.count))
    }

    private static func tempURL(_ prefix: String = "capslock-test") -> URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("\(prefix)-\(UUID().uuidString).mp4")
    }

    @Test("Voices are in the clip, and a copy without them has no trace of them")
    func voicesCanBeRemoved() async throws {
        let source = Self.tempURL(), with = Self.tempURL(), without = Self.tempURL(), upright = Self.tempURL()
        defer { [source, with, without, upright].forEach { try? FileManager.default.removeItem(at: $0) } }
        _ = try await Self.recorded(withFriend: true).save(to: source, now: CMTime(seconds: 703, preferredTimescale: 600))

        let file = AVURLAsset(url: source)
        let tracks = try #require(try await ClipVoiceTracks.find(in: file))
        let mixed = try Self.sound(tracks.mixed, in: file)
        #expect(Self.level(Self.game, in: mixed, from: 0.2, to: 2.8) > 0.2)
        #expect(Self.level(Self.friend, in: mixed, from: 1.1, to: 1.9) > 0.2)
        // In the right place: silent before and after the friend talks.
        #expect(Self.level(Self.friend, in: mixed, from: 0.1, to: 0.9) < 0.01)
        #expect(Self.level(Self.friend, in: mixed, from: 2.1, to: 2.9) < 0.01)

        try await ClipExportService.export(source, from: 0, to: 3, shape: .original, destination: with)
        try await ClipExportService.export(source, from: 0, to: 3, shape: .original, includeVoice: false, destination: without)
        try await ClipExportService.export(source, from: 0.5, to: 2.5, shape: .uprightWhole, includeVoice: false, destination: upright)
        for (url, heard, length) in [(with, true, 3.0), (without, false, 3.0), (upright, false, 2.0)] {
            let asset = AVURLAsset(url: url)
            let sound = try await asset.loadTracks(withMediaType: .audio)
            #expect(sound.count == 1)
            #expect(abs(try await asset.load(.duration).seconds - length) < 0.15)
            let samples = try Self.sound(try #require(sound.first), in: asset)
            #expect(Self.level(Self.game, in: samples, from: 0.2, to: length - 0.2) > 0.2)
            let voice = Self.level(Self.friend, in: samples, from: 1, to: length == 3 ? 1.9 : 1.4)
            #expect(heard ? voice > 0.2 : voice < 0.005, "voice level \(voice)")
        }
        let shape = try #require(try await AVURLAsset(url: upright).loadTracks(withMediaType: .video).first)
        #expect(try await shape.load(.naturalSize) == ClipShape.uprightSize)
    }

    @Test("Without a party there is one soundtrack and no switch")
    func noParty() async throws {
        let source = Self.tempURL()
        defer { try? FileManager.default.removeItem(at: source) }
        _ = try await Self.recorded(withFriend: false).save(to: source, now: CMTime(seconds: 703, preferredTimescale: 600))
        let file = AVURLAsset(url: source)
        #expect(try await file.loadTracks(withMediaType: .audio).count == 1)
        #expect(try await ClipVoiceTracks.find(in: file) == nil)
    }

    @Test("The editor shows the switch only for clips with voices")
    @MainActor
    func editorSwitch() async throws {
        let source = Self.tempURL(), foreign = Self.tempURL("obs-recording")
        defer { [source, foreign].forEach { try? FileManager.default.removeItem(at: $0) } }
        _ = try await Self.recorded(withFriend: true).save(to: source, now: CMTime(seconds: 703, preferredTimescale: 600))
        try FileManager.default.copyItem(at: source, to: foreign)
        let model = ClipEditorModel(url: source)
        await model.load()
        #expect(model.hasVoice && model.includeVoice)
        let volumes = { () -> [Float] in
            (model.player.currentItem?.audioMix?.inputParameters ?? []).map {
                var start: Float = -1, end: Float = -1
                var range = CMTimeRange()
                _ = $0.getVolumeRamp(for: .zero, startVolume: &start, endVolume: &end, timeRange: &range)
                return start
            }
        }
        #expect(volumes() == [1, 0])
        model.includeVoice = false
        #expect(volumes() == [0, 1])
        model.close()

        let other = ClipEditorModel(url: foreign)
        await other.load()
        #expect(!other.hasVoice)
        other.close()
    }

    @Test("Reads the voice page's sound at any speed and rejects nonsense")
    func decodes() {
        let half = [Int16](repeating: 16_384, count: 4_410).withUnsafeBytes { Data($0).base64EncodedString() }
        let samples = ClipVoice.decode(base64: half, rate: 44_100)
        #expect(samples.count == 4_800)
        #expect(samples.allSatisfy { abs($0 - 0.5) < 0.001 })
        #expect(ClipVoice.decode(base64: half, rate: 48_000).count == 4_410)
        #expect(ClipVoice.decode(base64: "not sound!", rate: 48_000).isEmpty)
        #expect(ClipVoice.decode(base64: half, rate: 0).isEmpty)
        #expect(ClipVoice.decode(base64: half, rate: .nan).isEmpty)
    }

    @Test("A slow delivery does not shift the voice, and drifting clocks are followed")
    func clock() {
        var clock = ClipVoiceClock()
        #expect(abs(clock.endTime(pageTime: 1, arrival: 501.02) - 501.02) < 0.0001)
        #expect(abs(clock.endTime(pageTime: 1.1, arrival: 501.4) - 501.12) < 0.001)
        #expect(abs(clock.endTime(pageTime: 1.2, arrival: 501.21) - 501.21) < 0.001)
        for i in 0..<36_000 { _ = clock.endTime(pageTime: 2 + Double(i) / 10, arrival: 502.01 + Double(i) / 10 * 1.0001) }
        #expect(abs(clock.endTime(pageTime: 3_602, arrival: 4_102.37) - 4_102.37) < 0.01)
    }

    @Test("Voices do not pile up in memory")
    func bounded() {
        let buffer = ClipBuffer(seconds: 1)
        for i in 0..<200 {
            buffer.appendVoice(ClipVoiceChunk(start: CMTime(value: CMTimeValue(i * 4_800), timescale: 48_000), samples: [Float](repeating: 0.1, count: 4_800)))
        }
        #expect(buffer.bytesHeld < 48_000 * 4 * 3)
        buffer.reset()
        #expect(buffer.bytesHeld == 0)
    }
}
