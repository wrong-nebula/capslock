import AppKit
import Foundation

/// Takes one browser game from a folder to its itch.io page. Nothing is sent until the creator has seen
/// what would change and presses Upload.
@MainActor
@Observable
final class PublishModel {
    enum Step: Equatable { case editing, checking, comparing, ready, uploading, done }

    private(set) var step: Step = .editing
    private(set) var folder: URL?
    private(set) var report: WebGameReport?
    private(set) var preview: UploadPreview?
    private(set) var progress = 0.0
    private(set) var uploadedSomething = false
    private(set) var errorText: String?

    private(set) var butlerPath: String?
    private(set) var isSignedIn = false
    private(set) var isSigningIn = false
    @ObservationIgnored private var signInExpired = false

    private(set) var isSubmitting = false
    private(set) var submitText: String?
    private(set) var wasSubmitted = false

    var pageText: String { didSet { if pageText != oldValue { forgetReview(); defaults.set(pageText, forKey: Keys.page) } } }
    var channel: String { didSet { if channel != oldValue { forgetReview(); defaults.set(channel, forKey: Keys.channel) } } }

    static let usualChannel = "html5"
    private enum Keys {
        static let folder = "publish.folder", page = "publish.page", channel = "publish.channel", butler = "publish.butler"
    }

    @ObservationIgnored private var work: Task<Void, Never>?
    @ObservationIgnored private var signInWork: Task<Void, Never>?
    @ObservationIgnored private let defaults: UserDefaults
    @ObservationIgnored private let home: URL
    @ObservationIgnored private let send: @Sendable (URLRequest) async throws -> (Data, URLResponse)

    init(
        defaults: UserDefaults = .standard,
        home: URL = FileManager.default.homeDirectoryForCurrentUser,
        send: @escaping @Sendable (URLRequest) async throws -> (Data, URLResponse) = { try await URLSession.shared.data(for: $0) }
    ) {
        self.defaults = defaults
        self.home = home
        self.send = send
        pageText = defaults.string(forKey: Keys.page) ?? ""
        channel = defaults.string(forKey: Keys.channel) ?? Self.usualChannel
        folder = defaults.string(forKey: Keys.folder).map { URL(fileURLWithPath: $0, isDirectory: true) }
    }

    var page: ItchPage? { ItchPage(pageText) }
    var isBusy: Bool { [.checking, .comparing, .uploading].contains(step) }
    var canReview: Bool {
        !isBusy && report?.canUpload == true && page != nil && ItchPage.isName(channel) && butlerPath != nil && isSignedIn && !isSigningIn
    }

    // MARK: 1. The folder

    /// Called when the panel appears, because butler, the sign-in and the files can all change outside the app.
    func refresh() {
        refreshButler()
        if let folder, step == .editing, !isBusy { choose(folder) }
    }

    func choose(_ url: URL) {
        guard step != .uploading else { return }
        folder = url
        defaults.set(url.path, forKey: Keys.folder)
        forgetReview()
        work?.cancel()
        report = nil
        step = .checking
        work = Task {
            let report = await Self.check(url)
            guard !Task.isCancelled else { return }
            self.report = report
            step = .editing
        }
    }

    // MARK: 2. itch.io's upload tool

    func refreshButler() {
        butlerPath = ItchUploadService.findButler(chosen: defaults.string(forKey: Keys.butler), home: home)
        isSignedIn = !signInExpired && ItchUploadService.isSignedIn(home: home)
    }

    func chooseButler(_ url: URL) {
        guard FileManager.default.isExecutableFile(atPath: url.path) else {
            errorText = "That file can’t be run. Choose the file named “butler”."
            return
        }
        errorText = nil
        defaults.set(url.path, forKey: Keys.butler)
        refreshButler()
    }

    /// `replacing` signs butler out first, for another account or a sign-in that itch.io no longer accepts.
    func signIn(replacing: Bool = false, openBrowser: @escaping @Sendable (URL) -> Void) {
        guard let butlerPath, !isSigningIn, !isBusy else { return }
        forgetReview()
        isSigningIn = true
        signInWork = Task {
            do {
                let butler = ItchUploadService(butlerPath: butlerPath)
                if replacing || signInExpired { try await butler.signOut() }
                try await butler.signIn(openBrowser: openBrowser)
                signInExpired = false
            } catch is CancellationError {
            } catch {
                errorText = error.localizedDescription
            }
            isSigningIn = false
            refreshButler()
        }
    }

    // MARK: 3. Review, then upload

    func review() {
        guard canReview, let folder, let page, let butlerPath else { return }
        let channel = channel
        errorText = nil
        step = .comparing
        work = Task {
            do {
                // Checked again, because the game may have been rebuilt since the folder was chosen.
                let report = await Self.check(folder)
                try Task.checkCancellation()
                self.report = report
                guard report.canUpload else { step = .editing; return }
                let preview = try await ItchUploadService(butlerPath: butlerPath).preview(folder: folder, page: page, channel: channel)
                try Task.checkCancellation()
                self.preview = preview
                step = .ready
            } catch {
                finish(with: error, at: .editing)
            }
        }
    }

    func upload() {
        guard step == .ready, let preview, preview.hasChanges, let report, let folder, let page, let butlerPath else { return }
        let channel = channel
        errorText = nil
        progress = 0
        step = .uploading
        work = Task {
            do {
                // Only send what was reviewed.
                guard await Self.check(folder).fingerprint == report.fingerprint else {
                    self.preview = nil
                    throw ItchUploadError.failed("The files changed since you reviewed them. Review the changes again.")
                }
                try Task.checkCancellation()
                uploadedSomething = try await ItchUploadService(butlerPath: butlerPath)
                    .upload(folder: folder, page: page, channel: channel) { value in
                        Task { @MainActor [weak self] in
                            guard let self, self.step == .uploading else { return }
                            self.progress = max(self.progress, value)
                        }
                    }
                step = .done
            } catch {
                finish(with: error, at: self.preview == nil ? .editing : .ready)
            }
        }
    }

    func discardReview() {
        if step == .ready { forgetReview() }
    }

    func cancel() {
        work?.cancel()
        signInWork?.cancel()
    }

    /// Back to the start for the next version of the game.
    func startAgain() {
        guard step == .done, let folder else { return }
        choose(folder)
    }

    // MARK: 4. Add it to CAPSLOCK

    /// Sends only the public link, like the form on capslock.run. A person reviews it before it is listed.
    func submitToCapslock() {
        guard step == .done, let page, !isSubmitting, !wasSubmitted else { return }
        isSubmitting = true
        submitText = nil
        var request = URLRequest(url: URL(string: "https://capslock.run/api/v1/publish/url")!, timeoutInterval: 30)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONEncoder().encode(["url": page.url.absoluteString])
        Task {
            struct Reply: Decodable { let ok: Bool; let error: String? }
            if let (data, _) = try? await send(request), let reply = try? JSONDecoder().decode(Reply.self, from: data) {
                wasSubmitted = reply.ok
                submitText = reply.ok ? "Sent. Someone reviews it before it appears on CAPSLOCK." : (reply.error ?? "That didn’t work. Try again later.")
            } else {
                submitText = "Could not reach capslock.run. Try again."
            }
            isSubmitting = false
        }
    }

    // MARK: -

    /// For tests.
    func waitUntilIdle() async {
        await work?.value
        await signInWork?.value
    }

    /// A review only counts for the exact folder, page and channel it was made for.
    private func forgetReview() {
        guard step != .uploading else { return }
        preview = nil
        errorText = nil
        submitText = nil
        wasSubmitted = false
        if step == .checking { return }
        work?.cancel()
        step = .editing
    }

    private func finish(with error: Error, at step: Step) {
        // A newer action already moved on, and this one was cancelled for it.
        guard self.step == .comparing || self.step == .uploading else { return }
        self.step = step
        if error is CancellationError { return }
        errorText = error.localizedDescription
        if error as? ItchUploadError == .notSignedIn {
            signInExpired = true
            isSignedIn = false
        }
    }

    private nonisolated static func check(_ folder: URL) async -> WebGameReport {
        await Task.detached(priority: .userInitiated) { WebGameChecker().check(folder) }.value
    }
}
