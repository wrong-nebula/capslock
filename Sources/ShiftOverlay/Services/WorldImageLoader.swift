import AppKit
import CryptoKit
import Foundation
import ImageIO

/// Memory-bounded, GPU-friendly game artwork loader:
/// - Uses `NSCache` capped at 48 images / 40 MB so RAM never grows unbounded
/// - Downsamples local & remote cover art off `@MainActor` via ImageIO (`maxPixelSize: 640`)
/// - Exposes pure in-memory lookups for SwiftUI `body` (zero synchronous disk I/O during layout)
@MainActor
final class WorldImageLoader {
    static let shared = WorldImageLoader()

    private let memoryCache: NSCache<NSString, NSImage> = {
        let cache = NSCache<NSString, NSImage>()
        cache.countLimit = 48
        cache.totalCostLimit = 40 * 1024 * 1024 // 40 MB cap
        return cache
    }()
    private var inFlight: Set<String> = []

    private var diskCacheDir: URL {
        CapslockPaths.directory("cache/thumbnails")
    }

    private func storeInMemory(_ image: NSImage, forKey key: String) {
        let w = max(1, Int(image.size.width))
        let h = max(1, Int(image.size.height))
        let cost = min(w * h * 4, 8 * 1024 * 1024)
        memoryCache.setObject(image, forKey: key as NSString, cost: cost)
    }

    func memoryCachedImage(forKey key: String?) -> NSImage? {
        guard let key, !key.isEmpty else { return nil }
        return memoryCache.object(forKey: key as NSString)
    }

    /// Evicts decoded artwork bitmaps when the overlay sits hidden in the background;
    /// disk-cached & bundled covers reload off-main-actor in <5ms on reopen.
    func trimMemoryForIdle() {
        memoryCache.removeAllObjects()
    }

    func bundledImage(named artworkName: String?) -> NSImage? {
        guard let artworkName, !artworkName.isEmpty else { return nil }
        let cacheKey = "bundle:\(artworkName)"
        if let cached = memoryCache.object(forKey: cacheKey as NSString) { return cached }

        var candidates: [URL] = []
        if let resURL = Bundle.main.resourceURL {
            candidates.append(resURL.appendingPathComponent("Artwork/\(artworkName).heic"))
            candidates.append(resURL.appendingPathComponent("Artwork/\(artworkName).jpg"))
            candidates.append(resURL.appendingPathComponent("Artwork/\(artworkName).png"))
        }
        let devArtworkDir = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
            .appendingPathComponent("Resources/Artwork")
        candidates.append(devArtworkDir.appendingPathComponent("\(artworkName).heic"))
        candidates.append(devArtworkDir.appendingPathComponent("\(artworkName).jpg"))
        candidates.append(devArtworkDir.appendingPathComponent("\(artworkName).png"))

        for url in candidates where FileManager.default.fileExists(atPath: url.path) {
            if let img = Self.downsampledImage(at: url, maxPixelSize: 800) {
                storeInMemory(img, forKey: cacheKey)
                return img
            }
        }
        return nil
    }

    func loadBundledImageAsync(named artworkName: String?, onLoaded: @escaping @MainActor (NSImage) -> Void) {
        guard let artworkName, !artworkName.isEmpty else { return }
        let cacheKey = "bundle:\(artworkName)"
        if let cached = memoryCache.object(forKey: cacheKey as NSString) {
            onLoaded(cached)
            return
        }
        let resourceURL = Bundle.main.resourceURL
        Task.detached(priority: .utility) {
            var candidates: [URL] = []
            if let resURL = resourceURL {
                candidates.append(resURL.appendingPathComponent("Artwork/\(artworkName).heic"))
                candidates.append(resURL.appendingPathComponent("Artwork/\(artworkName).jpg"))
                candidates.append(resURL.appendingPathComponent("Artwork/\(artworkName).png"))
            }
            let devDir = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
                .appendingPathComponent("Resources/Artwork")
            candidates.append(devDir.appendingPathComponent("\(artworkName).heic"))
            candidates.append(devDir.appendingPathComponent("\(artworkName).jpg"))
            candidates.append(devDir.appendingPathComponent("\(artworkName).png"))

            for url in candidates where FileManager.default.fileExists(atPath: url.path) {
                if let cg = Self.downsampledCGImage(at: url, maxPixelSize: 800) {
                    let img = NSImage(cgImage: cg, size: NSSize(width: cg.width, height: cg.height))
                    await MainActor.run {
                        self.storeInMemory(img, forKey: cacheKey)
                        onLoaded(img)
                    }
                    return
                }
            }
        }
    }

    func localImage(atPath path: String?) -> NSImage? {
        guard let path, !path.isEmpty else { return nil }
        let cacheKey = "file:\(path)"
        if let cached = memoryCache.object(forKey: cacheKey as NSString) { return cached }
        guard FileManager.default.fileExists(atPath: path) else { return nil }

        if path.hasSuffix(".app") {
            let icon = NSWorkspace.shared.icon(forFile: path)
            icon.size = NSSize(width: 192, height: 192)
            storeInMemory(icon, forKey: cacheKey)
            return icon
        }

        guard let img = Self.downsampledImage(at: URL(fileURLWithPath: path), maxPixelSize: 640) else {
            return nil
        }
        storeInMemory(img, forKey: cacheKey)
        return img
    }

    func loadLocalImageAsync(atPath path: String?, onLoaded: @escaping @MainActor (NSImage) -> Void) {
        guard let path, !path.isEmpty else { return }
        let cacheKey = "file:\(path)"
        if let cached = memoryCache.object(forKey: cacheKey as NSString) {
            onLoaded(cached)
            return
        }
        if path.hasSuffix(".app") {
            if let icon = localImage(atPath: path) {
                onLoaded(icon)
            }
            return
        }
        Task.detached(priority: .utility) {
            let url = URL(fileURLWithPath: path)
            guard FileManager.default.fileExists(atPath: path),
                  let cg = Self.downsampledCGImage(at: url, maxPixelSize: 640) else { return }
            let img = NSImage(cgImage: cg, size: NSSize(width: cg.width, height: cg.height))
            await MainActor.run {
                self.storeInMemory(img, forKey: cacheKey)
                onLoaded(img)
            }
        }
    }

    func appIconImage(forAppPath path: String?) -> NSImage? {
        guard let path, !path.isEmpty else { return nil }
        let cacheKey = "icon:\(path)"
        if let cached = memoryCache.object(forKey: cacheKey as NSString) { return cached }
        guard FileManager.default.fileExists(atPath: path) else { return nil }
        let icon = NSWorkspace.shared.icon(forFile: path)
        icon.size = NSSize(width: 192, height: 192)
        storeInMemory(icon, forKey: cacheKey)
        return icon
    }

    func cachedRemoteImage(for urlString: String?) -> NSImage? {
        guard let urlString, !urlString.isEmpty else { return nil }
        return memoryCache.object(forKey: urlString as NSString)
    }

    func fetchRemoteImageIfNeeded(urlString: String?, onLoaded: @escaping @MainActor (NSImage) -> Void) {
        guard let urlString, !urlString.isEmpty,
              let url = URL(string: urlString),
              url.scheme == "https" || url.scheme == "http" else {
            return
        }
        if let cached = memoryCache.object(forKey: urlString as NSString) {
            onLoaded(cached)
            return
        }
        guard !inFlight.contains(urlString) else { return }
        inFlight.insert(urlString)

        let diskURL = diskFileURL(for: urlString)
        let cacheDir = diskCacheDir

        Task.detached(priority: .utility) {
            defer {
                Task { @MainActor in self.inFlight.remove(urlString) }
            }

            // 1. Check disk cache off MainActor with downsampling
            if FileManager.default.fileExists(atPath: diskURL.path),
               let cg = Self.downsampledCGImage(at: diskURL, maxPixelSize: 640) {
                let img = NSImage(cgImage: cg, size: NSSize(width: cg.width, height: cg.height))
                await MainActor.run {
                    self.storeInMemory(img, forKey: urlString)
                    onLoaded(img)
                }
                return
            }

            // 2. Fetch over network & downsample
            var req = URLRequest(url: url)
            req.timeoutInterval = 4.0
            guard let (data, resp) = try? await URLSession.shared.data(for: req),
                  let http = resp as? HTTPURLResponse,
                  (200...299).contains(http.statusCode),
                  let cg = Self.downsampledCGImage(data: data, maxPixelSize: 640) else {
                return
            }

            try? FileManager.default.createDirectory(at: cacheDir, withIntermediateDirectories: true)
            try? data.write(to: diskURL, options: [.atomic])

            let img = NSImage(cgImage: cg, size: NSSize(width: cg.width, height: cg.height))
            await MainActor.run {
                self.storeInMemory(img, forKey: urlString)
                onLoaded(img)
            }
        }
    }

    private static let ogRegexes: [NSRegularExpression] = [
        #"<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']"#,
        #"<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']"#,
        #"<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']"#
    ].compactMap { try? NSRegularExpression(pattern: $0, options: [.caseInsensitive]) }

    /// Discovers OpenGraph (`og:image`) or `twitter:image` thumbnail URL for any user-pinned playable web URL.
    func discoverOpenGraphImageURL(for pageURLString: String) async -> String? {
        guard let url = URL(string: pageURLString),
              url.scheme == "https" || url.scheme == "http" else {
            return nil
        }
        var req = URLRequest(url: url)
        req.timeoutInterval = 3.0
        req.setValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)", forHTTPHeaderField: "User-Agent")
        guard let (data, _) = try? await URLSession.shared.data(for: req),
              let html = String(data: data.prefix(65_536), encoding: .utf8) else {
            return nil
        }

        let fullRange = NSRange(html.startIndex..<html.endIndex, in: html)
        for regex in Self.ogRegexes {
            if let match = regex.firstMatch(in: html, range: fullRange),
               match.numberOfRanges > 1,
               let range = Range(match.range(at: 1), in: html) {
                let raw = String(html[range])
                if raw.hasPrefix("http") { return raw }
                if let resolved = URL(string: raw, relativeTo: url)?.absoluteString {
                    return resolved
                }
            }
        }
        return nil
    }

    private func diskFileURL(for key: String) -> URL {
        let digest = SHA256.hash(data: Data(key.utf8))
        let hex = digest.map { String(format: "%02x", $0) }.joined()
        return diskCacheDir.appendingPathComponent("\(hex).img")
    }

    private static func downsampledImage(at url: URL, maxPixelSize: Int) -> NSImage? {
        guard let cg = downsampledCGImage(at: url, maxPixelSize: maxPixelSize) else { return nil }
        return NSImage(cgImage: cg, size: NSSize(width: cg.width, height: cg.height))
    }

    private nonisolated static func downsampledCGImage(at url: URL, maxPixelSize: Int) -> CGImage? {
        let opts: [CFString: Any] = [kCGImageSourceShouldCache: false]
        guard let source = CGImageSourceCreateWithURL(url as CFURL, opts as CFDictionary) else { return nil }
        return createThumbnail(from: source, maxPixelSize: maxPixelSize)
    }

    private nonisolated static func downsampledCGImage(data: Data, maxPixelSize: Int) -> CGImage? {
        let opts: [CFString: Any] = [kCGImageSourceShouldCache: false]
        guard let source = CGImageSourceCreateWithData(data as CFData, opts as CFDictionary) else { return nil }
        return createThumbnail(from: source, maxPixelSize: maxPixelSize)
    }

    private nonisolated static func createThumbnail(from source: CGImageSource, maxPixelSize: Int) -> CGImage? {
        let thumbOpts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixelSize
        ]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, thumbOpts as CFDictionary)
    }
}
