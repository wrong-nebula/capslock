import AppKit
import Foundation

struct SpawnBridgeService: Sendable {
    let baseURL = URL(string: "https://spawn.co")!

    @MainActor
    func openWorld(slug: String? = nil) -> Bool {
        let target: URL
        if let slug, !slug.isEmpty {
            target = baseURL.appendingPathComponent(slug)
        } else {
            target = baseURL
        }
        return NSWorkspace.shared.open(target)
    }

    @MainActor
    func copyMultiplayerPortalLink(worldSlug: String, squadCode: String) -> String {
        let urlString = "https://spawn.co/\(worldSlug)?party=\(squadCode)"
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(urlString, forType: .string)
        return urlString
    }

    @MainActor
    func stageSaviPrompt(_ prompt: String) {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(prompt, forType: .string)
    }
}
