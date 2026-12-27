import AVFoundation
import CoreMedia
import Foundation
import Testing
@testable import ShiftOverlay

@Suite("Clips")
struct ClipTests {
    // MARK: - Fake game

    /// Left half red, right half blue, with a grey level in the top strip that grows with `step`.
    private static func frame(width: Int = 640, height: Int = 360, step: Int = 0) -> CVPixelBuffer {
        var made: CVPixelBuffer?
        CVPixelBufferCreate(nil, width, height, kCVPixelFormatType_32BGRA,
                            [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &made)
        let buffer = made!
        CVPixelBufferLockBaseAddress(buffer, [])
        let row = CVPixelBufferGetBytesPerRow(buffer)
        let base = CVPixelBufferGetBaseAddress(buffer)!.assumingMemoryBound(to: UInt8.self)
        for y in 0..<height {
            for x in 0..<width {
                let p = base + y * row + x * 4
                let left = x < width / 2
                p[0] = left ? 0 : 255; p[1] = 0; p[2] = left ? 255 : 0; p[3] = 255
                if y < height / 4 {
                    let grey = UInt8(min(255, step * 6))
                    p[0] = grey; p[1] = grey; p[2] = grey
                }
            }
        }
        CVPixelBufferUnlockBaseAddress(buffer, [])
        return buffer
    }

    private static func tone(at start: Double, seconds: Double = 0.1) -> CMSampleBuffer {
        let rate = 48_000.0, count = Int(rate * seconds)
        let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 2)!
        let pcm = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(count))!
        pcm.frameLength = AVAudioFrameCount(count)
        for channel in 0..<2 {
            for i in 0..<count {
                pcm.floatChannelData![channel][i] = Float(sin(2 * .pi * 440 * (start + Double(i) / rate))) * 0.3
            }
        }
        var timing = CMSampleTimingInfo(
            duration: CMTime(value: 1, timescale: 48_000),
            presentationTimeStamp: CMTime(seconds: start, preferredTimescale: 48_000), decodeTimeStamp: .invalid)
        var sample: CMSampleBuffer?
        CMSampleBufferCreate(allocator: nil, dataBuffer: nil, dataReady: false, makeDataReadyCallback: nil, refcon: nil,
                             formatDescription: format.formatDescription, sampleCount: count, sampleTimingEntryCount: 1,
                             sampleTimingArray: &timing, sampleSizeEntryCount: 0, sampleSizeArray: nil, sampleBufferOut: &sample)
        CMSampleBufferSetDataBufferFromAudioBufferList(sample!, blockBufferAllocator: nil, blockBufferMemoryAllocator: nil,
                                                       flags: 0, bufferList: pcm.audioBufferList)
        CMSampleBufferSetDataReady(sample!)
        return sample!
    }

    private static func tempURL() -> URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("clip-test-\(UUID().uuidString).mp4")
    }

    private static func time(_ seconds: Double) -> CMTime { CMTime(seconds: seconds, preferredTimescale: 600) }

    /// Records `length` seconds at 10 frames a second, starting at an uptime-like offset.
    private static func fill(_ buffer: ClipBuffer, from start: Double, length: Double, width: Int = 640, height: Int = 360) throws {
        for i in 0..<Int(length * 10) {
            let at = start + Double(i) / 10
            try buffer.appendVideo(frame(width: width, height: height, step: i), at: time(at))
            buffer.appendAudio(tone(at: at))
        }
    }

    private static func pixel(_ url: URL, at seconds: Double, x: Double, y: Double) async throws -> (r: Int, g: Int, b: Int) {
        let generator = AVAssetImageGenerator(asset: AVURLAsset(url: url))
        generator.requestedTimeToleranceBefore = .zero
        generator.requestedTimeToleranceAfter = .zero
        let image = try await generator.image(at: time(seconds)).image
        var bytes = [UInt8](repeating: 0, count: 4)
        let context = CGContext(data: &bytes, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
                                space: CGColorSpace(name: CGColorSpace.sRGB)!,
                                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        let w = Double(image.width), h = Double(image.height)
        context.draw(image, in: CGRect(x: -x * w, y: -(1 - y) * h, width: w, height: h))
        return (Int(bytes[0]), Int(bytes[1]), Int(bytes[2]))
    }

    // MARK: - Buffer

    @Test("Saves only the last seconds, with sound, and starts at the right moment")
    func savesTheEnd() async throws {
        let buffer = ClipBuffer(seconds: 2, framesPerSecond: 10)
        try Self.fill(buffer, from: 5000, length: 4)
        let url = Self.tempURL()
        defer { try? FileManager.default.removeItem(at: url) }

        let length = try await buffer.save(to: url, now: Self.time(5004))
        #expect(abs(length - 2) < 0.01)

        let asset = AVURLAsset(url: url)
        #expect(abs(try await asset.load(.duration).seconds - 2) < 0.15)
        #expect(try await asset.loadTracks(withMediaType: .video).count == 1)
        #expect(try await asset.loadTracks(withMediaType: .audio).count == 1)
        // Two seconds in is step 20, so the strip is about 120 grey. The very start would be black.
        let grey = try await Self.pixel(url, at: 0.02, x: 0.5, y: 0.1).r
        #expect(abs(grey - 120) < 22, "strip was \(grey)")
    }

    @Test("Memory stays level however long the game runs")
    func staysBounded() throws {
        let buffer = ClipBuffer(seconds: 1, framesPerSecond: 10)
        try Self.fill(buffer, from: 0, length: 4, width: 160, height: 90)
        let early = buffer.bytesHeld
        try Self.fill(buffer, from: 4, length: 12, width: 160, height: 90)
        #expect(buffer.bytesHeld < early * 2)
        buffer.reset()
        #expect(buffer.bytesHeld == 0)
    }

    @Test("A still picture is held until the moment of saving")
    func stillPicture() async throws {
        let buffer = ClipBuffer(seconds: 5, framesPerSecond: 10)
        try buffer.appendVideo(Self.frame(), at: Self.time(100))
        let url = Self.tempURL()
        defer { try? FileManager.default.removeItem(at: url) }
        #expect(abs(try await buffer.save(to: url, now: Self.time(103)) - 3) < 0.01)
        #expect(abs(try await AVURLAsset(url: url).load(.duration).seconds - 3) < 0.15)
    }

    @Test("Can save twice in a row and after the window changes size")
    func savesAgain() async throws {
        let buffer = ClipBuffer(seconds: 3, framesPerSecond: 10)
        try Self.fill(buffer, from: 10, length: 1)
        let urls = [Self.tempURL(), Self.tempURL()]
        defer { urls.forEach { try? FileManager.default.removeItem(at: $0) } }
        _ = try await buffer.save(to: urls[0], now: Self.time(11))
        try buffer.appendVideo(Self.frame(width: 320, height: 240), at: Self.time(11.1))
        try buffer.appendVideo(Self.frame(width: 320, height: 240), at: Self.time(11.6))
        #expect(abs(try await buffer.save(to: urls[1], now: Self.time(12)) - 0.9) < 0.02)
        let track = try #require(try await AVURLAsset(url: urls[1]).loadTracks(withMediaType: .video).first)
        #expect(try await track.load(.naturalSize) == CGSize(width: 320, height: 240))
    }

    @Test("Saving with nothing recorded says so and leaves no file")
    func nothingRecorded() async {
        let url = Self.tempURL()
        await #expect(throws: ClipError.nothingRecorded) {
            try await ClipBuffer().save(to: url, now: Self.time(1))
        }
        #expect(!FileManager.default.fileExists(atPath: url.path))
    }

    // MARK: - Export

    @Test("Trims, and makes an upright video from the chosen side")
    func uprightExport() async throws {
        let buffer = ClipBuffer(seconds: 3, framesPerSecond: 10)
        try Self.fill(buffer, from: 0, length: 3)
        let source = Self.tempURL(), left = Self.tempURL(), right = Self.tempURL(), whole = Self.tempURL(), plain = Self.tempURL()
        defer { [source, left, right, whole, plain].forEach { try? FileManager.default.removeItem(at: $0) } }
        _ = try await buffer.save(to: source, now: Self.time(3))

        async let a: Void = ClipExportService.export(source, from: 0.5, to: 2, shape: .uprightCrop(position: 0), destination: left)
        async let b: Void = ClipExportService.export(source, from: 0.5, to: 2, shape: .uprightCrop(position: 1), destination: right)
        async let c: Void = ClipExportService.export(source, from: 0.5, to: 2, shape: .uprightWhole, destination: whole)
        async let d: Void = ClipExportService.export(source, from: 1, to: 2, shape: .original, destination: plain)
        _ = try await (a, b, c, d)

        for url in [left, right, whole] {
            let asset = AVURLAsset(url: url)
            let track = try #require(try await asset.loadTracks(withMediaType: .video).first)
            #expect(try await track.load(.naturalSize) == ClipShape.uprightSize)
            #expect(abs(try await asset.load(.duration).seconds - 1.5) < 0.15)
            #expect(try await asset.loadTracks(withMediaType: .audio).count == 1)
        }
        let leftPixel = try await Self.pixel(left, at: 0.5, x: 0.5, y: 0.6)
        let rightPixel = try await Self.pixel(right, at: 0.5, x: 0.5, y: 0.6)
        #expect(leftPixel.r > 180 && leftPixel.b < 80)
        #expect(rightPixel.b > 180 && rightPixel.r < 80)
        // The whole picture is in the middle, so both sides show at once.
        let wholeLeft = try await Self.pixel(whole, at: 0.5, x: 0.2, y: 0.52)
        let wholeRight = try await Self.pixel(whole, at: 0.5, x: 0.8, y: 0.52)
        #expect(wholeLeft.r > 180 && wholeRight.b > 180)

        let plainTrack = try #require(try await AVURLAsset(url: plain).loadTracks(withMediaType: .video).first)
        #expect(try await plainTrack.load(.naturalSize) == CGSize(width: 640, height: 360))
    }

    // MARK: - Which window

    private static func window(_ id: CGWindowID, _ bundle: String, _ title: String, app: String = "", width: CGFloat = 1200) -> ClipWindow {
        ClipWindow(id: id, bundleID: bundle, appName: app, title: title, size: CGSize(width: width, height: 800))
    }

    @Test("Records only a browser window that opened with the game")
    func picksTheGameWindow() {
        let chrome = "com.google.Chrome"
        let launched = Date()
        let game = ClipGame(id: "hexgl", title: "HexGL", isWeb: true, launchedAt: launched, windowsBeforeLaunch: [1])
        let inbox = Self.window(1, chrome, "Inbox about HexGL")
        let opened = Self.window(2, chrome, "HexGL by BKcore")

        #expect(ClipWindowPicker.pick(for: game, from: [inbox, opened], now: launched)?.id == 2)
        #expect(ClipWindowPicker.pick(for: game, from: [inbox], now: launched) == nil)
        // A new window without the name counts only right after launch, and only if it is the only one.
        let untitled = Self.window(3, chrome, "Loading")
        #expect(ClipWindowPicker.pick(for: game, from: [inbox, untitled], now: launched)?.id == 3)
        #expect(ClipWindowPicker.pick(for: game, from: [inbox, untitled], now: launched.addingTimeInterval(60)) == nil)
        #expect(ClipWindowPicker.pick(for: game, from: [untitled, Self.window(4, chrome, "Bank")], now: launched) == nil)
    }

    @Test("Finds a native game by its app, and never guesses")
    func picksNativeWindow() {
        let known = ClipGame(id: "a", title: "Anything", bundleID: "com.example.game", isWeb: false, launchedAt: Date())
        let windows = [
            Self.window(1, "com.example.game", "Launcher", width: 500),
            Self.window(2, "com.example.game", "Main"),
            Self.window(3, "com.apple.Safari", "Hades")
        ]
        #expect(ClipWindowPicker.pick(for: known, from: windows)?.id == 2)
        let steam = ClipGame(id: "b", title: "Hades", isWeb: false, launchedAt: Date())
        #expect(ClipWindowPicker.pick(for: steam, from: windows) == nil)
        #expect(ClipWindowPicker.pick(for: steam, from: windows + [Self.window(4, "x", "", app: "Hades")])?.id == 4)
    }

    @Test("Video size keeps the shape, is even, and never exceeds 1920")
    func videoSize() {
        #expect(ClipWindowPicker.videoSize(for: CGSize(width: 1512, height: 945), scale: 2) == (1920, 1200))
        #expect(ClipWindowPicker.videoSize(for: CGSize(width: 641, height: 361), scale: 1) == (640, 360))
        #expect(ClipWindowPicker.videoSize(for: CGSize(width: 500, height: 1000), scale: 2) == (960, 1920))
    }

    @Test("Two clips saved in the same second get different names")
    func clipNames() throws {
        let gallery = GameMediaGalleryService()
        let game = "clip-name-test-\(UUID().uuidString)"
        let date = Date()
        let first = gallery.newClipURL(for: game, date: date)
        let folder = first.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        try Data().write(to: first)
        #expect(gallery.newClipURL(for: game, date: date) != first)
        #expect(first.pathExtension == "mp4")
    }
}
