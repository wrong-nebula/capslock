import AVFoundation
import CoreMedia
import Foundation
import VideoToolbox

enum ClipError: LocalizedError, Equatable {
    case nothingRecorded
    case encoderUnavailable
    case writeFailed(String)

    var errorDescription: String? {
        switch self {
        case .nothingRecorded: "Nothing recorded yet"
        case .encoderUnavailable: "This Mac could not start video encoding"
        case .writeFailed(let reason): "Could not save the clip: \(reason)"
        }
    }
}

/// Keeps the last few seconds of a game in memory as compressed video plus sound.
/// Nothing touches the disk until `save` is called.
final class ClipBuffer: @unchecked Sendable {
    /// Encoded buffers are never changed after they are stored, so they are safe to hand to the writer.
    private struct Snapshot: @unchecked Sendable {
        let video: [CMSampleBuffer]
        let audio: [CMSampleBuffer]
        let voice: [ClipVoiceChunk]
        let start: CMTime
        let end: CMTime
    }

    let seconds: Double
    private let framesPerSecond: Int32

    private let encoderLock = NSLock()
    private var session: VTCompressionSession?
    private var width: Int32 = 0
    private var height: Int32 = 0
    private var lastFrame: CVPixelBuffer?
    private var lastFrameTime = CMTime.invalid

    private let ringLock = NSLock()
    private var video: [CMSampleBuffer] = []
    private var audio: [CMSampleBuffer] = []
    private var voice: [ClipVoiceChunk] = []
    private var generation = 0

    init(seconds: Double = 30, framesPerSecond: Int32 = 60) {
        self.seconds = seconds
        self.framesPerSecond = framesPerSecond
    }

    deinit {
        if let session { VTCompressionSessionInvalidate(session) }
    }

    // MARK: - Filling

    func appendVideo(_ pixels: CVPixelBuffer, at time: CMTime) throws {
        encoderLock.lock()
        defer { encoderLock.unlock() }

        let w = Int32(CVPixelBufferGetWidth(pixels)), h = Int32(CVPixelBufferGetHeight(pixels))
        if session == nil || w != width || h != height {
            try startEncoder(width: w, height: h)
        }
        try encode(pixels, at: time)
        lastFrame = pixels
        lastFrameTime = time
    }

    /// Copies the sound, because the system reuses the memory it delivers it in.
    func appendAudio(_ sample: CMSampleBuffer) {
        guard let copy = Self.copyAudio(sample) else { return }
        ringLock.lock()
        defer { ringLock.unlock() }
        audio.append(copy)
        let cutoff = CMSampleBufferGetPresentationTimeStamp(copy) - CMTime(seconds: seconds + 1, preferredTimescale: 600)
        if let keep = audio.firstIndex(where: { CMSampleBufferGetPresentationTimeStamp($0) >= cutoff }), keep > 0 {
            audio.removeFirst(keep)
        }
    }

    /// Party voice is kept apart from the game, so it can be left out later.
    func appendVoice(_ chunk: ClipVoiceChunk) {
        guard !chunk.samples.isEmpty else { return }
        ringLock.lock()
        defer { ringLock.unlock() }
        voice.append(chunk)
        let cutoff = chunk.start - CMTime(seconds: seconds + 1, preferredTimescale: 600)
        voice.removeAll { $0.end < cutoff }
    }

    func reset() {
        encoderLock.lock()
        if let session { VTCompressionSessionInvalidate(session) }
        session = nil
        lastFrame = nil
        lastFrameTime = .invalid
        encoderLock.unlock()

        ringLock.lock()
        generation += 1
        video.removeAll()
        audio.removeAll()
        voice.removeAll()
        ringLock.unlock()
    }

    var bytesHeld: Int {
        ringLock.lock()
        defer { ringLock.unlock() }
        return (video + audio).reduce(voice.reduce(0) { $0 + $1.samples.count * 4 }) { $0 + CMSampleBufferGetTotalSampleSize($1) }
    }

    // MARK: - Saving

    /// Writes the last `seconds` up to `now` as an .mp4. Recording carries on while it writes.
    @discardableResult
    func save(to url: URL, now: CMTime) async throws -> Double {
        let clip = try snapshot(now: now)
        try await Self.write(clip, to: url)
        return (clip.end - clip.start).seconds
    }

    private func snapshot(now: CMTime) throws -> Snapshot {
        encoderLock.lock()
        // A still picture sends no new frames, so repeat the last one to reach the moment of saving.
        if let lastFrame, now > lastFrameTime + CMTime(value: 1, timescale: framesPerSecond) {
            try? encode(lastFrame, at: now)
            lastFrameTime = now
        }
        if let session { VTCompressionSessionCompleteFrames(session, untilPresentationTimeStamp: .invalid) }
        encoderLock.unlock()

        ringLock.lock()
        defer { ringLock.unlock() }
        guard let first = video.first else { throw ClipError.nothingRecorded }
        let cutoff = now - CMTime(seconds: seconds, preferredTimescale: 600)
        let start = max(CMSampleBufferGetPresentationTimeStamp(first), cutoff)
        guard now > start else { throw ClipError.nothingRecorded }
        let keyIndex = Self.startIndex(in: video, cutoff: start)
        return Snapshot(
            video: Array(video[keyIndex...]),
            audio: audio.filter {
                let t = CMSampleBufferGetPresentationTimeStamp($0)
                return t >= start && t < now
            },
            voice: voice.filter { $0.end > start && $0.start < now },
            start: start,
            end: now
        )
    }

    /// The last key frame at or before `cutoff`. Video can only be decoded from a key frame.
    private static func startIndex(in samples: [CMSampleBuffer], cutoff: CMTime) -> Int {
        samples.lastIndex { isKeyFrame($0) && CMSampleBufferGetPresentationTimeStamp($0) <= cutoff } ?? 0
    }

    private static func isKeyFrame(_ sample: CMSampleBuffer) -> Bool {
        guard let list = CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: false) as? [[CFString: Any]],
              let first = list.first else { return true }
        return (first[kCMSampleAttachmentKey_NotSync] as? Bool) != true
    }

    private static func write(_ clip: Snapshot, to url: URL) async throws {
        guard let format = clip.video.first.flatMap(CMSampleBufferGetFormatDescription) else {
            throw ClipError.nothingRecorded
        }
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
        writer.shouldOptimizeForNetworkUse = true

        let videoInput = AVAssetWriterInput(mediaType: .video, outputSettings: nil, sourceFormatHint: format)
        videoInput.expectsMediaDataInRealTime = false
        writer.add(videoInput)

        // With party voice there are two soundtracks: the mix, which plays, and the game alone, which is
        // switched off and only used to make a copy without the voices.
        var soundtracks = clip.audio.isEmpty ? [] : [clip.audio]
        if !clip.voice.isEmpty {
            guard let both = ClipVoice.tracks(game: clip.audio, voice: clip.voice, start: clip.start, end: clip.end) else {
                throw ClipError.writeFailed("the party voice could not be added")
            }
            soundtracks = [both.mixed, both.gameOnly]
        }
        var feeds = [Feed(input: videoInput, samples: clip.video)]
        for (index, samples) in soundtracks.enumerated() {
            let input = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC,
                AVSampleRateKey: 48_000,
                AVNumberOfChannelsKey: 2,
                AVEncoderBitRateKey: 160_000
            ])
            input.expectsMediaDataInRealTime = false
            input.marksOutputTrackAsEnabled = index == 0
            writer.add(input)
            feeds.append(Feed(input: input, samples: samples))
        }

        guard writer.startWriting() else {
            throw ClipError.writeFailed(writer.error?.localizedDescription ?? "unknown")
        }
        writer.startSession(atSourceTime: clip.start)

        await withTaskGroup(of: Void.self) { group in
            for feed in feeds {
                group.addTask { await feed.run() }
            }
        }
        writer.endSession(atSourceTime: clip.end)
        await writer.finishWriting()
        guard writer.status == .completed else {
            try? FileManager.default.removeItem(at: url)
            throw ClipError.writeFailed(writer.error?.localizedDescription ?? "unknown")
        }
    }

    private final class Feed: @unchecked Sendable {
        private let input: AVAssetWriterInput
        private let samples: [CMSampleBuffer]
        private var next = 0
        private var finished = false

        init(input: AVAssetWriterInput, samples: [CMSampleBuffer]) {
            self.input = input
            self.samples = samples
        }

        func run() async {
            await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
                input.requestMediaDataWhenReady(on: DispatchQueue(label: "gg.capslock.clip.write")) { [self] in
                    guard !finished else { return }
                    while input.isReadyForMoreMediaData {
                        guard next < samples.count, input.append(samples[next]) else {
                            finished = true
                            input.markAsFinished()
                            done.resume()
                            return
                        }
                        next += 1
                    }
                }
            }
        }
    }

    // MARK: - Encoding

    private func startEncoder(width w: Int32, height h: Int32) throws {
        if let session { VTCompressionSessionInvalidate(session) }
        session = nil
        // Frames of different sizes cannot share one video track, so a new size starts a new clip.
        ringLock.lock()
        generation += 1
        video.removeAll()
        audio.removeAll()
        voice.removeAll()
        ringLock.unlock()

        var created: VTCompressionSession?
        let status = VTCompressionSessionCreate(
            allocator: nil, width: w, height: h, codecType: kCMVideoCodecType_H264,
            encoderSpecification: nil, imageBufferAttributes: nil, compressedDataAllocator: nil,
            outputCallback: nil, refcon: nil, compressionSessionOut: &created
        )
        guard status == noErr, let created else { throw ClipError.encoderUnavailable }

        // About 14 Mbps at 1080p60, scaled to the picture size.
        let bitrate = max(3_000_000, Int(Double(w) * Double(h) * Double(framesPerSecond) * 0.113))
        let settings: [(CFString, CFTypeRef)] = [
            (kVTCompressionPropertyKey_RealTime, kCFBooleanTrue),
            (kVTCompressionPropertyKey_AllowFrameReordering, kCFBooleanFalse),
            (kVTCompressionPropertyKey_ProfileLevel, kVTProfileLevel_H264_High_AutoLevel),
            (kVTCompressionPropertyKey_ExpectedFrameRate, framesPerSecond as CFNumber),
            (kVTCompressionPropertyKey_MaxKeyFrameIntervalDuration, 1 as CFNumber),
            (kVTCompressionPropertyKey_AverageBitRate, bitrate as CFNumber),
            (kVTCompressionPropertyKey_ColorPrimaries, kCMFormatDescriptionColorPrimaries_ITU_R_709_2),
            (kVTCompressionPropertyKey_TransferFunction, kCMFormatDescriptionTransferFunction_ITU_R_709_2),
            (kVTCompressionPropertyKey_YCbCrMatrix, kCMFormatDescriptionYCbCrMatrix_ITU_R_709_2)
        ]
        for (key, value) in settings {
            VTSessionSetProperty(created, key: key, value: value)
        }
        VTCompressionSessionPrepareToEncodeFrames(created)
        session = created
        width = w
        height = h
    }

    private func encode(_ pixels: CVPixelBuffer, at time: CMTime) throws {
        guard let session else { throw ClipError.encoderUnavailable }
        ringLock.lock()
        let current = generation
        ringLock.unlock()
        let status = VTCompressionSessionEncodeFrame(
            session, imageBuffer: pixels, presentationTimeStamp: time, duration: .invalid,
            frameProperties: nil, infoFlagsOut: nil
        ) { [weak self] status, _, sample in
            guard status == noErr, let sample else { return }
            self?.store(sample, generation: current)
        }
        guard status == noErr else { throw ClipError.encoderUnavailable }
    }

    private func store(_ sample: CMSampleBuffer, generation sampleGeneration: Int) {
        ringLock.lock()
        defer { ringLock.unlock() }
        guard sampleGeneration == generation else { return }
        video.append(sample)
        guard Self.isKeyFrame(sample) else { return }
        let cutoff = CMSampleBufferGetPresentationTimeStamp(sample) - CMTime(seconds: seconds, preferredTimescale: 600)
        let keep = Self.startIndex(in: video, cutoff: cutoff)
        if keep > 0 { video.removeFirst(keep) }
    }

    private static func copyAudio(_ sample: CMSampleBuffer) -> CMSampleBuffer? {
        guard let format = CMSampleBufferGetFormatDescription(sample) else { return nil }
        let frames = CMSampleBufferGetNumSamples(sample)
        let audioFormat = AVAudioFormat(cmAudioFormatDescription: format)
        guard frames > 0,
              let pcm = AVAudioPCMBuffer(pcmFormat: audioFormat, frameCapacity: AVAudioFrameCount(frames)) else { return nil }
        pcm.frameLength = AVAudioFrameCount(frames)
        guard CMSampleBufferCopyPCMDataIntoAudioBufferList(
            sample, at: 0, frameCount: Int32(frames), into: pcm.mutableAudioBufferList
        ) == noErr else { return nil }
        return Self.sample(from: pcm, at: CMSampleBufferGetPresentationTimeStamp(sample))
    }

    static func sample(from pcm: AVAudioPCMBuffer, at time: CMTime) -> CMSampleBuffer? {
        var timing = CMSampleTimingInfo(
            duration: CMTime(value: 1, timescale: CMTimeScale(pcm.format.sampleRate)),
            presentationTimeStamp: time,
            decodeTimeStamp: .invalid
        )
        var copy: CMSampleBuffer?
        guard CMSampleBufferCreate(
            allocator: nil, dataBuffer: nil, dataReady: false, makeDataReadyCallback: nil, refcon: nil,
            formatDescription: pcm.format.formatDescription, sampleCount: Int(pcm.frameLength), sampleTimingEntryCount: 1, sampleTimingArray: &timing,
            sampleSizeEntryCount: 0, sampleSizeArray: nil, sampleBufferOut: &copy
        ) == noErr, let copy else { return nil }
        guard CMSampleBufferSetDataBufferFromAudioBufferList(
            copy, blockBufferAllocator: nil, blockBufferMemoryAllocator: nil, flags: 0, bufferList: pcm.audioBufferList
        ) == noErr else { return nil }
        CMSampleBufferSetDataReady(copy)
        return copy
    }
}
