import AppKit
import Foundation

/// Launches playable web games in frameless Chromium App Mode (`--app=<url>`) using your REAL
/// Chrome/Brave/Edge profile — keeping 100% of cookies, Google/X/Discord logins, password autofill,
/// and WebGPU acceleration while eliminating tab & address-bar clutter.
struct WebBrowserLauncherService: Sendable {
    struct BrowserApp: Identifiable, Sendable, Hashable {
        let id: String
        let name: String
        let appPath: String
        let executablePath: String
        let supportsAppMode: Bool
    }

    struct ChromeProfile: Identifiable, Sendable, Hashable {
        let id: String       // directory name e.g. "Default", "Profile 1"
        let displayName: String
    }

    func detectChromiumBrowsers() -> [BrowserApp] {
        let candidates: [(id: String, name: String, app: String, bin: String)] = [
            ("chrome", "Google Chrome", "/Applications/Google Chrome.app", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
            ("brave", "Brave Browser", "/Applications/Brave Browser.app", "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"),
            ("edge", "Microsoft Edge", "/Applications/Microsoft Edge.app", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"),
            ("vivaldi", "Vivaldi", "/Applications/Vivaldi.app", "/Applications/Vivaldi.app/Contents/MacOS/Vivaldi"),
            ("chromium", "Chromium", "/Applications/Chromium.app", "/Applications/Chromium.app/Contents/MacOS/Chromium")
        ]

        return candidates.compactMap { item in
            guard FileManager.default.isExecutableFile(atPath: item.bin) else { return nil }
            return BrowserApp(
                id: item.id,
                name: item.name,
                appPath: item.app,
                executablePath: item.bin,
                supportsAppMode: true
            )
        }
    }

    func detectChromeProfiles() -> [ChromeProfile] {
        let localStateURL = FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Application Support/Google/Chrome/Local State")
        guard let data = try? Data(contentsOf: localStateURL),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let profileDict = json["profile"] as? [String: Any],
              let infoCache = profileDict["info_cache"] as? [String: [String: Any]] else {
            return [ChromeProfile(id: "Default", displayName: "Default")]
        }

        let parsed = infoCache.map { dirName, meta in
            let name = (meta["name"] as? String)
                ?? (meta["shortcut_name"] as? String)
                ?? dirName
            return ChromeProfile(id: dirName, displayName: name)
        }.sorted { lhs, rhs in
            if lhs.id == "Default" { return true }
            if rhs.id == "Default" { return false }
            return lhs.displayName.localizedCaseInsensitiveCompare(rhs.displayName) == .orderedAscending
        }

        return parsed.isEmpty ? [ChromeProfile(id: "Default", displayName: "Default")] : parsed
    }

    /// Launches a URL in a frameless Chromium App Window (`--app=<url>`) preserving your signed-in profile.
    /// Returns the browser name used, or nil if it fell back to default browser.
    @MainActor
    @discardableResult
    func launch(
        url: URL,
        useAppMode: Bool,
        preferredBrowserID: String?,
        chromeProfileDir: String?
    ) -> String {
        let url = url.absoluteURL
        guard useAppMode, let appArgument = Self.appModeArgument(for: url) else {
            NSWorkspace.shared.open(url)
            return "Default Browser"
        }

        let browsers = detectChromiumBrowsers()
        let chosen = browsers.first(where: { $0.id == preferredBrowserID }) ?? browsers.first

        guard let browser = chosen else {
            NSWorkspace.shared.open(url)
            return "Default Browser"
        }

        var args = [appArgument]
        if browser.id == "chrome", let profile = chromeProfileDir, !profile.isEmpty {
            args.append("--profile-directory=\(profile)")
        }

        Self.openBrowser(appPath: browser.appPath, arguments: args) { opened in
            if !opened { NSWorkspace.shared.open(url) }
        }
        return "\(browser.name) App Window"
    }

    /// Starts the browser as an app of its own. As a child process of CAPSLOCK, macOS counts the two as
    /// one app: clips of the game could pick up CAPSLOCK's sounds and party voices.
    /// A new instance is needed for the arguments to arrive. If the browser is already open, it takes
    /// over the window and the new instance quits by itself.
    @MainActor
    static func openBrowser(appPath: String, arguments: [String], completion: @escaping @MainActor (Bool) -> Void) {
        let configuration = NSWorkspace.OpenConfiguration()
        configuration.arguments = arguments
        configuration.createsNewApplicationInstance = true
        configuration.addsToRecentItems = false
        NSWorkspace.shared.openApplication(at: URL(fileURLWithPath: appPath), configuration: configuration) { @Sendable _, error in
            // Called on a background thread, so this closure must not belong to the main actor.
            let opened = error == nil
            Task { @MainActor in completion(opened) }
        }
    }

    /// Chrome opens an empty tab, with no error, when `--app` gets an address without a scheme.
    static func appModeArgument(for url: URL) -> String? {
        guard let scheme = url.scheme, !scheme.isEmpty else { return nil }
        return "--app=\(url.absoluteString)"
    }

    var chromeExtensionPath: String {
        let bundled = Bundle.main.resourceURL?.appendingPathComponent("chrome-extension").path
        if let bundled, FileManager.default.fileExists(atPath: bundled) {
            return bundled
        }
        return URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
            .appendingPathComponent("chrome-extension").path
    }
}
