import Foundation

/// Lightweight zero-secret Twitch live-status checker for Squad friends.
/// Probes `https://www.twitch.tv/<channel>` metadata for `"isLiveBroadcast":true` so friends
/// currently streaming light up with a real `LIVE ON TWITCH` badge and 1-click watch link.
struct TwitchLiveService: Sendable {
    func checkIsLive(channel rawChannel: String) async -> Bool {
        let channel = rawChannel
            .replacingOccurrences(of: "https://twitch.tv/", with: "")
            .replacingOccurrences(of: "https://www.twitch.tv/", with: "")
            .trimmingCharacters(in: CharacterSet(charactersIn: " @/\n\t"))
            .lowercased()
        guard !channel.isEmpty, let url = URL(string: "https://www.twitch.tv/\(channel)") else {
            return false
        }

        var req = URLRequest(url: url)
        req.timeoutInterval = 3.5
        req.setValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)", forHTTPHeaderField: "User-Agent")
        guard let (data, resp) = try? await URLSession.shared.data(for: req),
              let http = resp as? HTTPURLResponse,
              (200..<300).contains(http.statusCode),
              let html = String(data: data.prefix(120_000), encoding: .utf8) else {
            return false
        }
        return html.contains("\"isLiveBroadcast\":true")
    }
}
