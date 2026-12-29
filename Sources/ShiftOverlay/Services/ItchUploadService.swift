import Darwin
import Foundation

/// A game's page on itch.io.
struct ItchPage: Equatable, Sendable {
    let user: String
    let game: String

    /// Accepts "https://maker.itch.io/comet" and "maker/comet".
    init?(_ text: String) {
        var text = text.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        for prefix in ["https://", "http://"] where text.hasPrefix(prefix) { text.removeFirst(prefix.count) }
        text = String(text.prefix { $0 != "?" && $0 != "#" })
        var parts = text.split(separator: "/", omittingEmptySubsequences: true).map(String.init)
        guard parts.count == 2 else { return nil }
        if parts[0].hasSuffix(".itch.io") { parts[0].removeLast(".itch.io".count) }
        guard parts.allSatisfy(Self.isName), parts[0] != "www", parts[0] != "itch" else { return nil }
        (user, game) = (parts[0], parts[1])
    }

    var url: URL { URL(string: "https://\(user).itch.io/\(game)")! }
    var displayName: String { "\(user).itch.io/\(game)" }

    static func isName(_ text: String) -> Bool {
        text.wholeMatch(of: /[a-z0-9_][a-z0-9_-]*/) != nil
    }
}

/// What an upload would change, from `butler push-preview`.
struct UploadPreview: Equatable, Sendable {
    struct File: Equatable, Sendable, Identifiable {
        let path: String
        let status: String
        let size: Int64
        var id: String { status + path }
    }
    var isFirstUpload: Bool
    var new: Int
    var modified: Int
    var deleted: Int
    /// The largest changes, not all of them.
    var largest: [File]

    var hasChanges: Bool { new + modified + deleted > 0 }
}

enum ItchUploadError: LocalizedError, Equatable {
    case notSignedIn, pageNotFound, needsUpdate, failed(String)

    var errorDescription: String? {
        switch self {
        case .notSignedIn: "Sign in to itch.io first."
        case .pageNotFound: "itch.io can’t find that page, or your account can’t upload to it. Check the link, and that you’re signed in to the right account."
        case .needsUpdate: "Your copy of butler is too old to show what would change. Update it, then try again."
        case .failed(let message): message
        }
    }

    /// butler reports errors as text, so the common ones are recognized here and the rest are shown as they are.
    static func from(_ message: String) -> ItchUploadError {
        let text = message.lowercased()
        if text.contains("expected command") || text.contains("unknown long flag") { return .needsUpdate }
        if text.contains("no credentials") || text.contains("(401)") || text.contains("invalid key") { return .notSignedIn }
        if text.contains("(404)") || text.contains("(403)") || text.contains("invalid game") || text.contains("invalid target") { return .pageNotFound }
        let first = message.split(separator: "\n").first.map(String.init) ?? ""
        return .failed(first.isEmpty ? "butler stopped without saying why. Try again." : "butler said: \(first.prefix(220))")
    }
}

/// One line of `butler --json` output.
struct ButlerMessage: Decodable, Sendable {
    struct Value: Decodable, Sendable {
        struct Counts: Decodable, Sendable { let new, modified, deleted: Int }
        struct Changed: Decodable, Sendable { let path: String; let status: String; let size: Int64 }
        struct Largest: Decodable, Sendable { let new, modified, deleted: [Changed] }
        let hasParent: Bool?
        let comparison: Counts?
        let topChangedFiles: Largest?
        let buildId: Int64?
        let skipped: Bool?
    }
    let type: String
    let message: String?
    let progress: Double?
    let uri: String?
    let value: Value?
}

/// Uploads with butler, itch.io's own upload tool. butler keeps the sign-in, and CAPSLOCK never reads it.
struct ItchUploadService: Sendable {
    let butlerPath: String

    // MARK: Finding butler

    static func findButler(chosen: String? = nil, home: URL = FileManager.default.homeDirectoryForCurrentUser) -> String? {
        let fm = FileManager.default
        if let chosen, fm.isExecutableFile(atPath: chosen) { return chosen }
        // The itch app keeps its own up-to-date copy here.
        let inItchApp = home.appendingPathComponent("Library/Application Support/itch/broth/butler")
        if let version = try? String(contentsOf: inItchApp.appendingPathComponent(".chosen-version"), encoding: .utf8) {
            let path = inItchApp.appendingPathComponent("versions/\(version.trimmingCharacters(in: .whitespacesAndNewlines))/butler").path
            if fm.isExecutableFile(atPath: path) { return path }
        }
        return LocalAgentRunnerService().resolveBinary(named: "butler")
    }

    /// Only looks whether butler's sign-in file is there. It is never opened.
    static func isSignedIn(home: URL = FileManager.default.homeDirectoryForCurrentUser) -> Bool {
        ProcessInfo.processInfo.environment["BUTLER_API_KEY"]?.isEmpty == false
            || FileManager.default.fileExists(atPath: home.appendingPathComponent("Library/Application Support/itch/butler_creds").path)
    }

    // MARK: Commands

    /// butler only signs in from a terminal, so it gets one. The browser does the rest.
    func signIn(openBrowser: @escaping @Sendable (URL) -> Void) async throws {
        _ = try await run(["--json", "login"], inTerminal: true) { message in
            guard message.type == "login", let uri = message.uri, let url = URL(string: uri),
                  url.scheme == "https", url.host() == "itch.io" else { return }
            openBrowser(url)
        }
    }

    /// Removes butler's saved sign-in from this Mac.
    func signOut() async throws {
        _ = try await run(["--json", "--assume-yes", "logout"])
    }

    /// Changes nothing on itch.io.
    func preview(folder: URL, page: ItchPage, channel: String) async throws -> UploadPreview {
        let result = try await run(["--json", "push-preview", folder.path, Self.target(page, channel)])
        guard let counts = result?.comparison else { throw ItchUploadError.from("") }
        let top = result?.topChangedFiles
        let largest = ((top?.new ?? []) + (top?.modified ?? []) + (top?.deleted ?? [])).sorted { $0.size > $1.size }
        return UploadPreview(
            isFirstUpload: result?.hasParent != true,
            new: counts.new, modified: counts.modified, deleted: counts.deleted,
            largest: largest.prefix(12).map { .init(path: $0.path, status: $0.status, size: $0.size) }
        )
    }

    /// Returns false when itch.io already had exactly these files.
    func upload(folder: URL, page: ItchPage, channel: String, onProgress: @escaping @Sendable (Double) -> Void) async throws -> Bool {
        let result = try await run(["--json", "push", "--if-changed", folder.path, Self.target(page, channel)]) { message in
            if message.type == "progress", let progress = message.progress { onProgress(progress) }
        }
        guard let result else { throw ItchUploadError.from("") }
        return result.skipped != true
    }

    private static func target(_ page: ItchPage, _ channel: String) -> String { "\(page.user)/\(page.game):\(channel)" }

    // MARK: Running butler

    private final class Running: @unchecked Sendable {
        private let lock = NSLock()
        private var process: Process?
        private var isCancelled = false
        private var collected = Data()

        /// False when it was cancelled before it started.
        func start(_ process: Process) throws -> Bool {
            try lock.withLock {
                if isCancelled { return false }
                try process.run()
                self.process = process
                return true
            }
        }
        func cancel() {
            lock.withLock {
                isCancelled = true
                if process?.isRunning == true { process?.terminate() }
            }
        }
        var wasCancelled: Bool { lock.withLock { isCancelled } }
        var errorText: String { lock.withLock { String(decoding: collected, as: UTF8.self) } }
        func collect(_ data: Data) { lock.withLock { collected.append(data) } }
    }

    private func run(
        _ arguments: [String],
        inTerminal: Bool = false,
        onMessage: @escaping @Sendable (ButlerMessage) -> Void = { _ in }
    ) async throws -> ButlerMessage.Value? {
        let running = Running()
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                DispatchQueue.global(qos: .userInitiated).async {
                    continuation.resume(with: Result { try runAndWait(arguments, inTerminal: inTerminal, running: running, onMessage: onMessage) })
                }
            }
        } onCancel: {
            running.cancel()
        }
    }

    private func runAndWait(
        _ arguments: [String],
        inTerminal: Bool,
        running: Running,
        onMessage: (ButlerMessage) -> Void
    ) throws -> ButlerMessage.Value? {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: butlerPath)
        process.arguments = arguments
        let output = Pipe(), errors = Pipe()
        process.standardOutput = output
        process.standardError = errors
        process.standardInput = FileHandle.nullDevice

        var ourEnd: FileHandle?
        if inTerminal {
            var main: Int32 = -1, other: Int32 = -1
            guard openpty(&main, &other, nil, nil, nil) == 0 else { throw ItchUploadError.failed("Could not start the sign-in. Try again.") }
            ourEnd = FileHandle(fileDescriptor: main, closeOnDealloc: true)
            process.standardInput = FileHandle(fileDescriptor: other, closeOnDealloc: true)
        }
        defer { try? ourEnd?.close() }

        do {
            guard try running.start(process) else { throw CancellationError() }
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            throw ItchUploadError.failed("butler could not be started. Install it again, or choose another copy.")
        }

        let errorsRead = DispatchGroup()
        DispatchQueue.global(qos: .utility).async(group: errorsRead) {
            running.collect(errors.fileHandleForReading.readDataToEndOfFile())
        }

        var result: ButlerMessage.Value?
        var failure: String?
        var pending = Data()
        let decoder = JSONDecoder()
        func read(_ line: Data) {
            guard let message = try? decoder.decode(ButlerMessage.self, from: line) else { return }
            switch message.type {
            case "result": result = message.value
            case "error": failure = message.message
            default: break
            }
            onMessage(message)
        }
        while case let data = output.fileHandleForReading.availableData, !data.isEmpty {
            pending.append(data)
            while let end = pending.firstIndex(of: UInt8(ascii: "\n")) {
                read(Data(pending[pending.startIndex..<end]))
                pending.removeSubrange(pending.startIndex...end)
            }
        }
        read(pending) // The last line may have no line break.
        process.waitUntilExit()
        errorsRead.wait()

        if running.wasCancelled { throw CancellationError() }
        if process.terminationStatus != 0 || failure != nil {
            throw ItchUploadError.from(failure ?? running.errorText)
        }
        return result
    }
}
