import AppKit
import Foundation

/// Layer-2 native messaging fallback for friends not yet running CAPSLOCK:
/// - iMessage (native macOS Messages compose service — zero Automation permissions)
/// - Steam Direct Chat (`steam://friends/message/<steamID>`)
/// - Discord (`discord://` + clipboard)
@MainActor
struct NativeMessageFallbackService {
    @discardableResult
    func shareViaiMessage(text: String) -> Bool {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)

        if let service = NSSharingService(named: .composeMessage),
           service.canPerform(withItems: [text]) {
            service.perform(withItems: [text])
            return true
        }
        if let encoded = text.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
           let smsURL = URL(string: "sms:&body=\(encoded)") {
            return NSWorkspace.shared.open(smsURL)
        }
        return false
    }

    @discardableResult
    func openSteamChat(steamID: String, message: String) -> Bool {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(message, forType: .string)
        if let url = URL(string: "steam://friends/message/\(steamID)") {
            return NSWorkspace.shared.open(url)
        }
        return false
    }

    @discardableResult
    func openDiscordWithCopiedMessage(_ message: String) -> Bool {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(message, forType: .string)
        if let url = URL(string: "discord://") {
            return NSWorkspace.shared.open(url)
        }
        return false
    }
}
