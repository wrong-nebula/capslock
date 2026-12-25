import Accelerate
import AppKit
import CoreGraphics
import Foundation
@preconcurrency import ScreenCaptureKit
import Vision

/// Tier-3 Skydive Engine: ScreenCaptureKit + Accelerate 8x6 Tile-Diff + Apple Vision OCR on ANE.
/// Enables Skydive #1..#N targets even inside fullscreen Metal/Steam games and Spawn WebGL canvases
/// that do not expose macOS Accessibility trees. Excludes password managers and SHIFT itself.
@MainActor
final class ScreenVisionOCRService {
    struct ScanReport: Sendable {
        let targets: [SkydiveTarget]
        let changedTileCount: Int
        let totalTileCount: Int
        let durationMs: Double
        let skippedUnchanged: Bool
        let errorMessage: String?
    }

    private var previousTileMeans: [UInt8] = []
    private var cachedTargets: [SkydiveTarget] = []

    private let excludedBundleIDs: Set<String> = [
        "dev.shift.overlay",
        "com.1password.1password",
        "com.agilebits.onepassword7",
        "com.bitwarden.desktop",
        "com.apple.Passwords",
        "com.apple.keychainaccess",
        "org.keepassxc.keepassxc",
        "com.dashlane.Dashlane"
    ]

    var hasScreenRecordingPermission: Bool {
        CGPreflightScreenCaptureAccess()
    }

    func requestScreenRecordingPermission() {
        _ = CGRequestScreenCaptureAccess()
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture") {
            NSWorkspace.shared.open(url)
        }
    }

    func captureAndRecognizeText(forceRefresh: Bool = false, maxTargets: Int = 20) async -> ScanReport {
        let start = CFAbsoluteTimeGetCurrent()

        guard hasScreenRecordingPermission else {
            return ScanReport(
                targets: [],
                changedTileCount: 0,
                totalTileCount: 48,
                durationMs: 0.2,
                skippedUnchanged: false,
                errorMessage: "Grant Screen Recording permission for Tier-3 Game/Canvas Vision OCR"
            )
        }

        do {
            let excluded = excludedBundleIDs
            let captured = try await Self.capturePrimaryDisplay(excludingBundleIDs: excluded)
            guard let (image, displaySize) = captured else {
                return ScanReport(targets: [], changedTileCount: 0, totalTileCount: 48, durationMs: 0, skippedUnchanged: false, errorMessage: "No active display")
            }

            // 8x6 Accelerate tile-diff check (Glide T5 style)
            let tileMeans = compute8x6TileMeans(image)
            let changedTiles = countChangedTiles(old: previousTileMeans, new: tileMeans)
            previousTileMeans = tileMeans

            if !forceRefresh && changedTiles == 0 && !cachedTargets.isEmpty {
                let ms = (CFAbsoluteTimeGetCurrent() - start) * 1000
                return ScanReport(
                    targets: cachedTargets,
                    changedTileCount: 0,
                    totalTileCount: 48,
                    durationMs: ms,
                    skippedUnchanged: true,
                    errorMessage: nil
                )
            }

            let recognized = try await Task.detached(priority: .userInitiated) {
                try Self.runVisionOCR(cgImage: image, displaySize: displaySize, maxTargets: maxTargets)
            }.value

            cachedTargets = recognized
            let ms = (CFAbsoluteTimeGetCurrent() - start) * 1000
            return ScanReport(
                targets: recognized,
                changedTileCount: changedTiles,
                totalTileCount: 48,
                durationMs: ms,
                skippedUnchanged: false,
                errorMessage: nil
            )
        } catch {
            let ms = (CFAbsoluteTimeGetCurrent() - start) * 1000
            return ScanReport(
                targets: [],
                changedTileCount: 0,
                totalTileCount: 48,
                durationMs: ms,
                skippedUnchanged: false,
                errorMessage: "ScreenCaptureKit OCR: \(error.localizedDescription)"
            )
        }
    }

    func synthesizeClick(at point: CGPoint) {
        guard let source = CGEventSource(stateID: .hidSystemState) else { return }
        let move = CGEvent(mouseEventSource: source, mouseType: .mouseMoved, mouseCursorPosition: point, mouseButton: .left)
        let down = CGEvent(mouseEventSource: source, mouseType: .leftMouseDown, mouseCursorPosition: point, mouseButton: .left)
        let up = CGEvent(mouseEventSource: source, mouseType: .leftMouseUp, mouseCursorPosition: point, mouseButton: .left)
        move?.post(tap: .cghidEventTap)
        down?.post(tap: .cghidEventTap)
        up?.post(tap: .cghidEventTap)
    }

    nonisolated private static func capturePrimaryDisplay(
        excludingBundleIDs: Set<String>
    ) async throws -> (CGImage, CGSize)? {
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        guard let display = content.displays.first else { return nil }
        let excludedApps = content.applications.filter { excludingBundleIDs.contains($0.bundleIdentifier) }
        let filter = SCContentFilter(display: display, excludingApplications: excludedApps, exceptingWindows: [])

        let config = SCStreamConfiguration()
        let scale = min(1.0, 1440.0 / Double(max(display.width, 1)))
        config.width = max(1, Int(Double(display.width) * scale))
        config.height = max(1, Int(Double(display.height) * scale))
        config.showsCursor = false

        let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
        return (image, CGSize(width: CGFloat(display.width), height: CGFloat(display.height)))
    }

    nonisolated private static func runVisionOCR(
        cgImage: CGImage,
        displaySize: CGSize,
        maxTargets: Int
    ) throws -> [SkydiveTarget] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .fast
        request.usesLanguageCorrection = false
        request.minimumTextHeight = 0.012

        let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
        try handler.perform([request])

        let observations = request.results ?? []
        var results: [SkydiveTarget] = []

        for obs in observations {
            guard results.count < maxTargets,
                  let candidate = obs.topCandidates(1).first else { continue }
            let text = candidate.string.trimmingCharacters(in: .whitespacesAndNewlines)
            guard text.count >= 2, text.count <= 32 else { continue }

            // Vision boundingBox uses bottom-left normalized coords → convert to macOS top-left screen coords
            let bb = obs.boundingBox
            let rect = CGRect(
                x: bb.origin.x * displaySize.width,
                y: (1.0 - bb.origin.y - bb.size.height) * displaySize.height,
                width: bb.size.width * displaySize.width,
                height: bb.size.height * displaySize.height
            )

            let num = results.count + 1
            results.append(
                SkydiveTarget(
                    id: 1000 + num,
                    number: num,
                    title: text,
                    role: "OCRText",
                    frame: rect,
                    isSimulated: false
                )
            )
        }

        return results
    }

    /// Downscales image to 8x6 grayscale via vImage (Accelerate) for instant tile-diff change detection.
    private func compute8x6TileMeans(_ cgImage: CGImage) -> [UInt8] {
        let cols = 8
        let rows = 6
        var pixels = [UInt8](repeating: 0, count: cols * rows)
        let colorSpace = CGColorSpaceCreateDeviceGray()
        guard let ctx = CGContext(
            data: &pixels,
            width: cols,
            height: rows,
            bitsPerComponent: 8,
            bytesPerRow: cols,
            space: colorSpace,
            bitmapInfo: CGImageAlphaInfo.none.rawValue
        ) else {
            return pixels
        }
        ctx.interpolationQuality = .low
        ctx.draw(cgImage, in: CGRect(x: 0, y: 0, width: cols, height: rows))

        // Use Accelerate vDSP to lightly quantize/smooth noise floor
        var floats = [Float](repeating: 0, count: pixels.count)
        vDSP_vfltu8(pixels, 1, &floats, 1, vDSP_Length(pixels.count))
        var scale: Float = 1.0 / 8.0
        vDSP_vsmul(floats, 1, &scale, &floats, 1, vDSP_Length(floats.count))
        var quantized = [UInt8](repeating: 0, count: pixels.count)
        vDSP_vfixu8(floats, 1, &quantized, 1, vDSP_Length(pixels.count))
        return quantized
    }

    private func countChangedTiles(old: [UInt8], new: [UInt8]) -> Int {
        guard old.count == new.count, !old.isEmpty else { return new.count }
        var changed = 0
        for i in 0..<new.count where old[i] != new[i] {
            changed += 1
        }
        return changed
    }
}
