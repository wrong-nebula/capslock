import Foundation
import Testing
@testable import ShiftOverlay

private struct Sandbox {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent("capslock-publish-\(UUID().uuidString)")
    var game: URL { root.appendingPathComponent("game", isDirectory: true) }
    var home: URL { root.appendingPathComponent("home", isDirectory: true) }
    var log: URL { root.appendingPathComponent("calls.txt") }

    init() throws {
        for folder in [game, home] { try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true) }
        try write("<script src=\"js/game.js\"></script>", "index.html")
        try write("load('art/hero.png')", "js/game.js")
        try write("png", "art/hero.png")
    }
    func remove() { try? FileManager.default.removeItem(at: root) }

    func write(_ text: String, _ path: String) throws {
        let url = game.appendingPathComponent(path)
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(text.utf8).write(to: url)
    }

    /// Stands in for butler. It prints the same JSON lines and writes down how it was called.
    func butler(preview: String = Self.firstPreview, push: String = Self.pushed) throws -> String {
        let creds = home.appendingPathComponent("Library/Application Support/itch/butler_creds").path
        let script = """
        #!/bin/sh
        echo "$@" >> "\(log.path)"
        case "$*" in
          *push-preview*) \(preview) ;;
          *logout*) rm -f "\(creds)" ;;
          *login*)
            if [ ! -t 0 ]; then echo '{"type":"error","message":"No credentials and stdin is not a terminal - terminating."}'; exit 1; fi
            echo '{"type":"login","uri":"https://evil.example/oauth"}'
            echo '{"type":"login","uri":"https://itch.io/user/oauth?client_id=butler"}'
            mkdir -p "$(dirname "\(creds)")"; echo secret > "\(creds)"
            echo '{"type":"result","value":{"status":"success"}}' ;;
          *push*) \(push) ;;
        esac
        """
        let url = root.appendingPathComponent("butler")
        try Data(script.utf8).write(to: url)
        try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: url.path)
        return url.path
    }
    static let firstPreview = #"echo '{"type":"log","level":"info","message":"hi"}'; echo 'not json'; echo '{"type":"result","value":{"channel":"html5","hasParent":false,"sourceSize":9,"comparison":{"new":5,"modified":0,"deleted":0,"same":0},"topChangedFiles":{"new":[{"path":"a.js","status":"new","size":2},{"path":"b.js","status":"new","size":7}],"modified":[],"deleted":[]}}}'"#
    static let samePreview = #"echo '{"type":"result","value":{"hasParent":true,"comparison":{"new":0,"modified":0,"deleted":0,"same":5}}}'"#
    static let pushed = #"echo '{"type":"progress","progress":0.5}'; printf '{"type":"result","value":{"buildId":7,"skipped":false}}'"#
    static func fails(_ message: String) -> String { "echo '{\"type\":\"error\",\"message\":\"\(message)\"}'; exit 1" }

    var calls: [String] { ((try? String(contentsOf: log, encoding: .utf8)) ?? "").split(separator: "\n").map(String.init) }

    @MainActor func model(
        butler: String,
        signedIn: Bool = true,
        send: @escaping @Sendable (URLRequest) async throws -> (Data, URLResponse) = { _ in throw URLError(.notConnectedToInternet) }
    ) async throws -> PublishModel {
        if signedIn {
            let itch = home.appendingPathComponent("Library/Application Support/itch")
            try FileManager.default.createDirectory(at: itch, withIntermediateDirectories: true)
            try Data("secret".utf8).write(to: itch.appendingPathComponent("butler_creds"))
        }
        let model = PublishModel(defaults: MemoryDefaults(), home: home, send: send)
        model.chooseButler(URL(fileURLWithPath: butler))
        model.pageText = "https://maker.itch.io/comet"
        model.choose(game)
        await model.waitUntilIdle()
        return model
    }
}

@Suite("Browser game checks")
struct WebGameCheckerTests {
    private func problems(_ box: Sandbox) -> [String] { WebGameChecker().check(box.game).problems.map(\.title) }

    @Test("A good folder passes, and files butler skips are not counted")
    func good() throws {
        let box = try Sandbox(); defer { box.remove() }
        try box.write("x", ".git/config")
        try box.write("x", ".DS_Store")
        let report = WebGameChecker().check(box.game)
        #expect(report.problems.isEmpty)
        #expect(report.canUpload)
        #expect(report.fileCount == 3)
    }

    @Test("Wrong capital letters and addresses from the top are found, but do not stop an upload")
    func references() throws {
        let box = try Sandbox(); defer { box.remove() }
        try box.write("img { background: url(../art/Hero.PNG) } a { background: url('https://x.com/Art/Hero.png') }", "css/a.css")
        try box.write("<script src=\"/js/game.js\"></script><img src=\"/nowhere.png\"><img src=\"//cdn.com/a.png\">", "index.html")
        let report = WebGameChecker().check(box.game)
        #expect(report.problems.map(\.title) == ["Capital letters don’t match", "Some addresses start with “/”"])
        #expect(report.problems[0].detail.contains("“../art/Hero.PNG” should be “hero.png”"))
        #expect(report.problems[1].detail.contains("/js/game.js"))
        #expect(!report.problems[1].detail.contains("nowhere"))
        #expect(report.canUpload)
    }

    @Test("Private files, a missing start page and a project folder stop the upload")
    func mustFix() throws {
        let box = try Sandbox(); defer { box.remove() }
        try box.write("KEY=1", "config/.env.local")
        try box.write("KEY=", ".env.example")
        #expect(problems(box) == ["Private files would become public"])

        try FileManager.default.removeItem(at: box.game.appendingPathComponent("config"))
        try FileManager.default.removeItem(at: box.game.appendingPathComponent("index.html"))
        try box.write("x", "node_modules/a/index.js")
        try box.write("<p>", "dist/index.html")
        let report = WebGameChecker().check(box.game)
        #expect(report.problems.map(\.title) == ["This is the project, not the finished game", "There is no index.html"])
        #expect(report.finishedFolder?.lastPathComponent == "dist")
        #expect(!report.canUpload)
        #expect(!WebGameChecker().check(box.root.appendingPathComponent("none")).canUpload)
    }

    @Test("itch.io's size limits are kept")
    func limits() throws {
        let box = try Sandbox(); defer { box.remove() }
        for n in 0..<997 { try box.write("", "many/\(n).txt") }
        #expect(problems(box).isEmpty)
        try box.write("", "many/one-more.txt")
        #expect(problems(box) == ["Too many files"])
        try FileManager.default.removeItem(at: box.game.appendingPathComponent("many"))

        // Takes no real disk space.
        for name in ["a.bin", "b.bin", "c.bin"] {
            try box.write("", name)
            let file = try FileHandle(forWritingTo: box.game.appendingPathComponent(name))
            try file.truncate(atOffset: 200_000_001)
            try file.close()
        }
        #expect(problems(box) == ["The game is too large", "Some files are too large"])
    }

    @Test("Paths are followed, but not out of the folder")
    func resolve() {
        #expect(WebGameChecker.resolve("../art/./a.png", from: "css") == "art/a.png")
        #expect(WebGameChecker.resolve("../../a.png", from: "css") == nil)
    }
}

@Suite("itch.io uploads")
@MainActor
struct ItchUploadTests {
    @Test("Only links to one game's page are accepted")
    func pages() {
        for text in ["https://maker.itch.io/comet", " Maker.itch.io/Comet/?a=1 ", "maker/comet"] {
            #expect(ItchPage(text)?.url.absoluteString == "https://maker.itch.io/comet")
        }
        for text in ["", "comet", "https://itch.io/comet", "https://maker.itch.io", "https://maker.itch.io/comet/edit",
                     "https://evil.com/comet", "https://maker.itch.io.evil.com/comet", "--flag/comet", "maker/comet:win"] {
            #expect(ItchPage(text) == nil, "\(text)")
        }
    }

    @Test("butler's errors become clear messages")
    func errors() {
        #expect(ItchUploadError.from("No credentials and stdin is not a terminal") == .notSignedIn)
        #expect(ItchUploadError.from("getting channel: itch.io API error (404): not found") == .pageNotFound)
        #expect(ItchUploadError.from("butler: error: expected command but got \"push-preview\"") == .needsUpdate)
        #expect(ItchUploadError.from("disk on fire\nstack") == .failed("butler said: disk on fire"))
    }

    @Test("Nothing is uploaded before the review, and the upload is what was reviewed")
    func reviewThenUpload() async throws {
        let box = try Sandbox(); defer { box.remove() }
        let model = try await box.model(butler: try box.butler())
        #expect(model.canReview)
        model.upload()
        #expect(model.step == .editing)
        #expect(box.calls.isEmpty)

        model.review()
        await model.waitUntilIdle()
        #expect(model.step == .ready)
        #expect(model.preview?.isFirstUpload == true)
        #expect(model.preview?.new == 5)
        #expect(model.preview?.largest.map(\.path) == ["b.js", "a.js"])

        model.upload()
        await model.waitUntilIdle()
        #expect(model.step == .done)
        #expect(model.uploadedSomething)
        #expect(box.calls == [
            "--json push-preview \(box.game.path) maker/comet:html5",
            "--json push --if-changed \(box.game.path) maker/comet:html5",
        ])
    }

    @Test("A change after the review stops the upload")
    func changedFiles() async throws {
        let box = try Sandbox(); defer { box.remove() }
        let model = try await box.model(butler: try box.butler())
        model.review()
        await model.waitUntilIdle()
        try box.write("new code here", "js/game.js")
        model.upload()
        await model.waitUntilIdle()
        #expect(model.step == .editing)
        #expect(model.errorText?.contains("changed since you reviewed") == true)
        #expect(box.calls.count == 1)

        model.review()
        await model.waitUntilIdle()
        model.pageText = "maker/other"
        #expect(model.step == .editing)
        #expect(model.preview == nil)
    }

    @Test("With no changes there is nothing to upload")
    func same() async throws {
        let box = try Sandbox(); defer { box.remove() }
        let model = try await box.model(butler: try box.butler(preview: Sandbox.samePreview))
        model.review()
        await model.waitUntilIdle()
        #expect(model.preview?.hasChanges == false)
        model.upload()
        #expect(model.step == .ready)
        #expect(box.calls.count == 1)
    }

    @Test("Sign-in runs in a terminal and only opens itch.io")
    func signIn() async throws {
        let box = try Sandbox(); defer { box.remove() }
        let model = try await box.model(butler: try box.butler(), signedIn: false)
        #expect(!model.isSignedIn)
        #expect(!model.canReview)
        let opened = Opened()
        model.signIn { opened.add($0) }
        await model.waitUntilIdle()
        #expect(model.isSignedIn)
        #expect(model.errorText == nil)
        #expect(opened.urls.map { $0.host() } == ["itch.io"])

        model.signIn(replacing: true) { _ in }
        await model.waitUntilIdle()
        #expect(box.calls == ["--json login", "--json --assume-yes logout", "--json login"])
        #expect(model.isSignedIn)
    }

    @Test("A failed upload keeps the review, and an expired sign-in asks again")
    func failures() async throws {
        let box = try Sandbox(); defer { box.remove() }
        let model = try await box.model(butler: try box.butler(push: Sandbox.fails("no space")))
        model.review()
        await model.waitUntilIdle()
        model.upload()
        await model.waitUntilIdle()
        #expect(model.step == .ready)
        #expect(model.errorText == "butler said: no space")

        let expired = try await box.model(butler: try box.butler(preview: Sandbox.fails("itch.io API error (401): invalid key")))
        expired.review()
        await expired.waitUntilIdle()
        #expect(expired.step == .editing)
        #expect(!expired.isSignedIn)
        expired.refreshButler()
        #expect(!expired.isSignedIn)
        expired.signIn { _ in }
        await expired.waitUntilIdle()
        #expect(expired.isSignedIn)
        #expect(box.calls.suffix(2) == ["--json --assume-yes logout", "--json login"])
    }

    @Test("Stopping ends butler and shows no error")
    func stop() async throws {
        let box = try Sandbox(); defer { box.remove() }
        let model = try await box.model(butler: try box.butler(push: "exec sleep 20"))
        model.review()
        await model.waitUntilIdle()
        let start = Date()
        model.upload()
        while box.calls.count < 2, Date().timeIntervalSince(start) < 5 { try await Task.sleep(for: .milliseconds(20)) }
        model.cancel()
        await model.waitUntilIdle()
        #expect(Date().timeIntervalSince(start) < 6)
        #expect(model.step == .ready)
        #expect(model.errorText == nil)
    }

    @Test("CAPSLOCK gets only the public link, and only after an upload")
    func submit() async throws {
        let box = try Sandbox(); defer { box.remove() }
        let sent = Sent()
        let model = try await box.model(butler: try box.butler(), send: { request in
            sent.add(request)
            return (Data(#"{"ok":true,"status":"pending"}"#.utf8), URLResponse())
        })
        model.submitToCapslock()
        #expect(sent.requests.isEmpty)
        model.review()
        await model.waitUntilIdle()
        model.upload()
        await model.waitUntilIdle()
        model.submitToCapslock()
        while model.isSubmitting { try await Task.sleep(for: .milliseconds(10)) }
        model.submitToCapslock()
        #expect(model.wasSubmitted)
        #expect(sent.requests.count == 1)
        #expect(sent.requests.first?.url?.absoluteString == "https://capslock.run/api/v1/publish/url")
        let body = try JSONDecoder().decode([String: String].self, from: sent.requests.first?.httpBody ?? Data())
        #expect(body == ["url": "https://maker.itch.io/comet"])
    }

    @Test("The itch app's copy of butler is found")
    func findButler() throws {
        let box = try Sandbox(); defer { box.remove() }
        let folder = box.home.appendingPathComponent("Library/Application Support/itch/broth/butler")
        try FileManager.default.createDirectory(at: folder.appendingPathComponent("versions/15.32.0"), withIntermediateDirectories: true)
        try Data("15.32.0\n".utf8).write(to: folder.appendingPathComponent(".chosen-version"))
        let binary = folder.appendingPathComponent("versions/15.32.0/butler").path
        try FileManager.default.copyItem(atPath: try box.butler(), toPath: binary)
        #expect(ItchUploadService.findButler(home: box.home) == binary)
    }
}

/// Keeps settings in memory. A real suite would leave a file in the user's Preferences folder.
private final class MemoryDefaults: UserDefaults {
    private var values: [String: Any] = [:]
    override func string(forKey key: String) -> String? { values[key] as? String }
    override func set(_ value: Any?, forKey key: String) { values[key] = value }
}
private final class Opened: @unchecked Sendable {
    private let lock = NSLock()
    private var list: [URL] = []
    var urls: [URL] { lock.withLock { list } }
    func add(_ url: URL) { lock.withLock { list.append(url) } }
}
private final class Sent: @unchecked Sendable {
    private let lock = NSLock()
    private var list: [URLRequest] = []
    var requests: [URLRequest] { lock.withLock { list } }
    func add(_ request: URLRequest) { lock.withLock { list.append(request) } }
}
