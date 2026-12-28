import AVFoundation
import CoreMedia
import Foundation

/// A short piece of party voice: mono, 48 kHz.
struct ClipVoiceChunk: Sendable {
    let start: CMTime
    let samples: [Float]
    var end: CMTime { start + CMTime(value: CMTimeValue(samples.count), timescale: 48_000) }
}

/// Turns the voice page's own clock into the Mac's clock, which the video uses.
struct ClipVoiceClock {
    private var offset: Double?
    private var last = 0.0

    /// `pageTime` is when the piece ended on the page's clock, `arrival` when it reached the app.
    /// The fastest delivery is the truest one. The slow rise follows two clocks that drift apart.
    mutating func endTime(pageTime: Double, arrival: Double) -> Double {
        let seen = arrival - pageTime
        if let offset, pageTime >= last {
            self.offset = min(seen, offset + (pageTime - last) * 0.0006)
        } else {
            offset = seen
        }
        last = pageTime
        return pageTime + (offset ?? seen)
    }
}

enum ClipVoice {
    static let rate = 48_000.0

    /// Decodes the 16-bit sound the voice page sends and brings it to 48 kHz.
    static func decode(base64: String, rate source: Double) -> [Float] {
        guard source >= 8_000, source <= 192_000, let data = Data(base64Encoded: base64) else { return [] }
        let input = data.withUnsafeBytes { raw in
            (0..<raw.count / 2).map { Float(Int16(littleEndian: raw.loadUnaligned(fromByteOffset: $0 * 2, as: Int16.self))) / 32_768 }
        }
        guard source != rate, input.count > 1 else { return input }
        let step = source / rate
        return (0..<Int((Double(input.count) / step).rounded())).map { index in
            let at = Double(index) * step
            let left = min(Int(at), input.count - 1), right = min(left + 1, input.count - 1)
            return input[left] + (input[right] - input[left]) * Float(at - Double(left))
        }
    }

    /// Two soundtracks of the same length: the game with the voices, and the game alone.
    static func tracks(
        game: [CMSampleBuffer], voice: [ClipVoiceChunk], start: CMTime, end: CMTime
    ) -> (mixed: [CMSampleBuffer], gameOnly: [CMSampleBuffer])? {
        let count = Int(((end - start).seconds * rate).rounded())
        guard count > 0 else { return nil }
        var left = [Float](repeating: 0, count: count), right = left

        var place = Placer(start: start)
        for sample in game {
            guard let (l, r) = stereo(sample) else { return nil }
            let at = place.position(of: CMSampleBufferGetPresentationTimeStamp(sample), count: l.count)
            for i in max(0, -at)..<max(max(0, -at), min(l.count, count - at)) {
                left[at + i] = l[i]
                right[at + i] = r[i]
            }
        }
        guard let gameOnly = samples(left, right, start: start) else { return nil }

        place = Placer(start: start)
        for chunk in voice {
            let at = place.position(of: chunk.start, count: chunk.samples.count)
            for i in max(0, -at)..<max(max(0, -at), min(chunk.samples.count, count - at)) {
                left[at + i] = max(-1, min(1, left[at + i] + chunk.samples[i]))
                right[at + i] = max(-1, min(1, right[at + i] + chunk.samples[i]))
            }
        }
        guard let mixed = samples(left, right, start: start) else { return nil }
        return (mixed, gameOnly)
    }

    /// Joins pieces that belong together exactly, so tiny timing differences do not click.
    private struct Placer {
        let start: CMTime
        var next: Int?

        init(start: CMTime) { self.start = start }

        mutating func position(of time: CMTime, count: Int) -> Int {
            var at = Int(((time - start).seconds * ClipVoice.rate).rounded())
            if let next, abs(next - at) < 240 { at = next }
            next = at + count
            return at
        }
    }

    private static func stereo(_ sample: CMSampleBuffer) -> ([Float], [Float])? {
        guard let description = CMSampleBufferGetFormatDescription(sample) else { return nil }
        let format = AVAudioFormat(cmAudioFormatDescription: description)
        let frames = CMSampleBufferGetNumSamples(sample)
        guard format.commonFormat == .pcmFormatFloat32, format.sampleRate == rate, frames > 0,
              let pcm = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(frames)) else { return nil }
        pcm.frameLength = AVAudioFrameCount(frames)
        guard CMSampleBufferCopyPCMDataIntoAudioBufferList(
            sample, at: 0, frameCount: Int32(frames), into: pcm.mutableAudioBufferList
        ) == noErr, let channels = pcm.floatChannelData else { return nil }
        let second = format.channelCount > 1 ? 1 : 0, stride = pcm.stride
        return ((0..<frames).map { channels[0][$0 * stride] }, (0..<frames).map { channels[second][$0 * stride] })
    }

    private static func samples(_ left: [Float], _ right: [Float], start: CMTime) -> [CMSampleBuffer]? {
        guard let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 2) else { return nil }
        var made: [CMSampleBuffer] = []
        for from in stride(from: 0, to: left.count, by: 4_800) {
            let frames = min(4_800, left.count - from)
            guard let pcm = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(frames)),
                  let channels = pcm.floatChannelData else { return nil }
            pcm.frameLength = AVAudioFrameCount(frames)
            for i in 0..<frames {
                channels[0][i] = left[from + i]
                channels[1][i] = right[from + i]
            }
            guard let sample = ClipBuffer.sample(from: pcm, at: start + CMTime(value: CMTimeValue(from), timescale: 48_000)) else { return nil }
            made.append(sample)
        }
        return made
    }
}
