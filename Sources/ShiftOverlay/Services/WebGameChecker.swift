import CryptoKit
import Foundation

/// What a browser game's folder holds, and what would stop it from working on itch.io.
struct WebGameReport: Sendable, Equatable {
    struct Problem: Identifiable, Sendable, Equatable {
        enum Level: Sendable { case mustFix, mayBreak }
        let level: Level
        let title: String
        let detail: String
        var id: String { title }
    }

    var fileCount = 0
    var totalBytes: Int64 = 0
    var problems: [Problem] = []
    /// The finished game, when the project folder around it was picked.
    var finishedFolder: URL?
    /// Changes when any file is added, removed or edited.
    var fingerprint = ""

    var canUpload: Bool { !problems.contains { $0.level == .mustFix } }
}

/// Checks a folder against itch.io's rules for browser games (https://itch.io/docs/creators/html5).
/// It only reads files, and never sends anything.
struct WebGameChecker: Sendable {
    static let maxFiles = 1_000
    static let maxTotalBytes: Int64 = 500 * 1_000_000
    static let maxFileBytes: Int64 = 200 * 1_000_000
    static let maxPathLength = 240
    /// Enough to show that a folder is far over the limit without reading all of it.
    private static let walkLimit = 5_000
    private static let maxScannedBytes: Int64 = 4_000_000

    /// butler leaves these out by itself.
    private static let ignoredNames: Set<String> = [".git", ".hg", ".svn", ".DS_Store", "__MACOSX", "Thumbs.db", ".itch"]
    private static let secretNames: Set<String> = [".dev.vars", ".npmrc", ".netrc", "id_rsa", "id_ed25519"]
    private static let secretExtensions: Set<String> = ["pem", "p12", "keystore"]
    private static let scannedExtensions: Set<String> = ["html", "htm", "css", "js", "mjs"]

    private static let reference = try! NSRegularExpression(
        pattern: #"["'(`]([^"'()`<>\n?#]{1,240}\.(?:png|jpe?g|gif|webp|svg|avif|ico|mp3|ogg|wav|m4a|mp4|webm|json|m?js|css|wasm|glb|gltf|bin|data|pck|atlas|fnt|ttf|otf|woff2?))["')`?#]"#,
        options: [.caseInsensitive]
    )

    func check(_ folder: URL) -> WebGameReport {
        var report = WebGameReport()
        var files: [String: Int64] = [:]
        var stamps: [String] = []
        var links: [String] = []
        var hasNodeModules = false
        var stoppedEarly = false

        guard let walker = FileManager.default.enumerator(atPath: folder.path) else {
            report.problems = [.init(level: .mustFix, title: "This folder can’t be opened", detail: "Choose it again, or pick another one.")]
            return report
        }
        while let path = walker.nextObject() as? String {
            let name = (path as NSString).lastPathComponent
            let attributes = walker.fileAttributes ?? [:]
            let type = attributes[.type] as? FileAttributeType
            if Self.ignoredNames.contains(name) || name.hasPrefix("._") {
                if type == .typeDirectory { walker.skipDescendants() }
                continue
            }
            if type == .typeDirectory {
                if name == "node_modules" {
                    hasNodeModules = true
                    walker.skipDescendants()
                }
                continue
            }
            if type == .typeSymbolicLink { links.append(path) }
            let size = (attributes[.size] as? NSNumber)?.int64Value ?? 0
            let changed = (attributes[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0
            files[path] = size
            stamps.append("\(path)|\(size)|\(changed)")
            if files.count >= Self.walkLimit {
                stoppedEarly = true
                break
            }
        }

        report.fileCount = files.count
        report.totalBytes = files.values.reduce(0, +)
        report.fingerprint = SHA256.hash(data: Data(stamps.sorted().joined(separator: "\n").utf8))
            .map { String(format: "%02x", $0) }.joined()

        func add(_ level: WebGameReport.Problem.Level, _ title: String, _ detail: String) {
            report.problems.append(.init(level: level, title: title, detail: detail))
        }

        if hasNodeModules {
            add(.mustFix, "This is the project, not the finished game", "It contains node_modules. Build the game, then choose the folder that the build makes, often called “dist” or “build”.")
        }
        if files["index.html"] == nil {
            let elsewhere = files.keys.first { $0.lowercased() == "index.html" }
            add(.mustFix, "There is no index.html", elsewhere.map { "Rename “\($0)” to “index.html”, all in small letters." }
                ?? "itch.io opens index.html first, so it must be directly inside this folder.")
        }
        if hasNodeModules || files["index.html"] == nil {
            report.finishedFolder = ["dist", "build", "out", "www", "export"]
                .map { folder.appendingPathComponent($0, isDirectory: true) }
                .first { FileManager.default.fileExists(atPath: $0.appendingPathComponent("index.html").path) }
        }

        let secrets = files.keys.filter(Self.looksSecret)
        if !secrets.isEmpty {
            add(.mustFix, "Private files would become public", "Remove these from the folder: \(Self.list(secrets)).")
        }
        if files.count > Self.maxFiles {
            let count = stoppedEarly ? "at least \(files.count.formatted())" : files.count.formatted()
            add(.mustFix, "Too many files", "itch.io allows \(Self.maxFiles.formatted()) files in a browser game. This folder has \(count).")
        }
        if report.totalBytes > Self.maxTotalBytes {
            add(.mustFix, "The game is too large", "itch.io allows \(Self.size(Self.maxTotalBytes)) for a browser game. This folder is \(Self.size(report.totalBytes)).")
        }
        let large = files.filter { $0.value > Self.maxFileBytes }.keys
        if !large.isEmpty {
            add(.mustFix, "Some files are too large", "Each file can be up to \(Self.size(Self.maxFileBytes)): \(Self.list(large)).")
        }
        let long = files.keys.filter { $0.count > Self.maxPathLength }
        if !long.isEmpty {
            add(.mustFix, "Some file names are too long", "A name and its folders can have up to \(Self.maxPathLength) characters: \(Self.list(long)).")
        }
        if !links.isEmpty {
            add(.mayBreak, "Some files are only links", "They point to files somewhere else, which itch.io may not have: \(Self.list(links)).")
        }
        if !stoppedEarly {
            addReferenceProblems(in: folder, files: files, add: add)
        }
        return report
    }

    /// Mistakes that work on a Mac and fail on itch.io: wrong capital letters, and addresses that start at the top of the site.
    private func addReferenceProblems(
        in folder: URL,
        files: [String: Int64],
        add: (WebGameReport.Problem.Level, String, String) -> Void
    ) {
        let byLowercase = Dictionary(files.keys.map { ($0.lowercased(), $0) }, uniquingKeysWith: { first, _ in first })
        var wrongCase: Set<String> = []
        var fromTop: Set<String> = []

        for (path, size) in files where size <= Self.maxScannedBytes && Self.scannedExtensions.contains((path as NSString).pathExtension.lowercased()) {
            guard let text = try? String(contentsOf: folder.appendingPathComponent(path), encoding: .utf8) else { continue }
            let ownFolder = (path as NSString).deletingLastPathComponent
            let isScript = path.lowercased().hasSuffix("js")
            for match in Self.reference.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
                guard let range = Range(match.range(at: 1), in: text) else { continue }
                let raw = String(text[range])
                let wanted = raw.removingPercentEncoding ?? raw
                if wanted.contains("://") || wanted.hasPrefix("//") || wanted.hasPrefix("data:") || wanted.hasPrefix("blob:") { continue }
                if wanted.hasPrefix("/") {
                    if byLowercase[String(wanted.dropFirst()).lowercased()] != nil { fromTop.insert(wanted) }
                    continue
                }
                // A script's paths usually start at the page, but an import starts at the script.
                let bases = isScript ? ["", ownFolder] : [ownFolder]
                let candidates = bases.compactMap { Self.resolve(wanted, from: $0) }
                if candidates.contains(where: { files[$0] != nil }) { continue }
                if let real = candidates.lazy.compactMap({ byLowercase[$0.lowercased()] }).first {
                    wrongCase.insert("“\(wanted)” should be “\((real as NSString).lastPathComponent)”")
                }
            }
        }
        if !wrongCase.isEmpty {
            add(.mayBreak, "Capital letters don’t match", "This works on a Mac but not on itch.io: \(Self.list(wrongCase)).")
        }
        if !fromTop.isEmpty {
            add(.mayBreak, "Some addresses start with “/”", "itch.io won’t find these files. Use addresses without the first “/”: \(Self.list(fromTop)).")
        }
    }

    /// Follows "./" and "../". Nil when the path leaves the game's folder.
    static func resolve(_ path: String, from folder: String) -> String? {
        var parts = folder.split(separator: "/").map(String.init)
        for part in path.split(separator: "/") where part != "." {
            if part == ".." {
                if parts.isEmpty { return nil }
                parts.removeLast()
            } else {
                parts.append(String(part))
            }
        }
        return parts.joined(separator: "/")
    }

    private static func looksSecret(_ path: String) -> Bool {
        let name = (path as NSString).lastPathComponent.lowercased()
        if name == ".env.example" { return false }
        return name == ".env" || name.hasPrefix(".env.") || secretNames.contains(name)
            || secretExtensions.contains((name as NSString).pathExtension)
    }

    private static func list(_ items: some Collection<String>) -> String {
        let shown = items.sorted().prefix(4).joined(separator: ", ")
        return items.count > 4 ? "\(shown) and \(items.count - 4) more" : shown
    }

    static func size(_ bytes: Int64) -> String {
        ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file)
    }
}
