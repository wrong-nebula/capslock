import CryptoKit
import Foundation

/// Zero-knowledge AES-256-GCM end-to-end encryption for CAPSLOCK Party Relay rooms.
/// Uses the room code as AEAD Associated Data (AAD) so ciphertexts cannot be replayed across rooms.
enum PartyE2EECrypto {
    static func generateRoomKeyBase64URL() -> String {
        let key = SymmetricKey(size: .bits256)
        let raw = key.withUnsafeBytes { Data($0) }
        return base64URLEncode(raw)
    }

    static func symmetricKey(fromBase64URL encoded: String) -> SymmetricKey? {
        guard let data = base64URLDecode(encoded), data.count == 32 else {
            return nil
        }
        return SymmetricKey(data: data)
    }

    /// Derives a one-way zero-knowledge HMAC-SHA256 room membership token from the 256-bit room key.
    /// Sent to Cloudflare Durable Objects (`?auth=...`) so unauthorized clients cannot join `/ws` or read `/history`,
    /// while the server can never recover the E2EE decryption key.
    static func deriveRoomAuthToken(roomID: String, keyBase64URL: String) -> String? {
        guard let key = symmetricKey(fromBase64URL: keyBase64URL) else { return nil }
        let normalizedRoom = normalizeRoomCode(roomID)
        let mac = HMAC<SHA256>.authenticationCode(for: Data("capslock-auth:\(normalizedRoom)".utf8), using: key)
        return base64URLEncode(Data(mac))
    }

    /// Deterministically derives a private 1-on-1 DM room code for a specific friend.
    static func directMessageRoomCode(peerA: String, peerB: String) -> String {
        let sorted = [peerA.lowercased(), peerB.lowercased()].sorted().joined(separator: ":")
        let digest = SHA256.hash(data: Data("capslock-dm:\(sorted)".utf8))
        let hex = digest.prefix(8).map { String(format: "%02x", $0) }.joined()
        return "dm-\(hex)"
    }

    static func seal(plaintext: String, roomID: String, keyBase64URL: String) -> String? {
        guard let key = symmetricKey(fromBase64URL: keyBase64URL) else { return nil }
        let normalizedRoom = normalizeRoomCode(roomID)
        let data = Data(plaintext.utf8)
        let aad = Data("capslock-room:\(normalizedRoom)".utf8)
        guard let sealed = try? AES.GCM.seal(data, using: key, authenticating: aad),
              let combined = sealed.combined else {
            return nil
        }
        return combined.base64EncodedString()
    }

    static func open(ciphertextBase64: String, roomID: String, keyBase64URL: String) -> String? {
        guard let key = symmetricKey(fromBase64URL: keyBase64URL),
              let combined = Data(base64Encoded: ciphertextBase64) else {
            return nil
        }
        let normalizedRoom = normalizeRoomCode(roomID)
        let aad = Data("capslock-room:\(normalizedRoom)".utf8)
        guard let box = try? AES.GCM.SealedBox(combined: combined),
              let opened = try? AES.GCM.open(box, using: key, authenticating: aad) else {
            return nil
        }
        return String(data: opened, encoding: .utf8)
    }

    static func normalizeRoomCode(_ raw: String) -> String {
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_"))
        let cleaned = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
            .unicodeScalars
            .filter { allowed.contains($0) }
            .map(String.init)
            .joined()
        let clipped = String(cleaned.prefix(64))
        return clipped.count >= 2 ? clipped : "capslock-squad"
    }

    static func makeRoomInviteLink(roomCode: String, keyBase64URL: String, relayURL: String?) -> String {
        let code = normalizeRoomCode(roomCode)
        var components = URLComponents()
        components.scheme = "capslock"
        components.host = "room"
        var items: [URLQueryItem] = [
            URLQueryItem(name: "code", value: code),
            URLQueryItem(name: "key", value: keyBase64URL)
        ]
        if let relay = sanitizeRelayURL(relayURL) {
            items.append(URLQueryItem(name: "relay", value: relay))
        }
        components.queryItems = items
        return components.string ?? "capslock://room?code=\(code)&key=\(keyBase64URL)"
    }

    static func parseRoomInviteLink(_ raw: String) -> (roomCode: String, keyBase64URL: String?, relayURL: String?)? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed),
              let scheme = url.scheme?.lowercased(),
              (scheme == "capslock" || scheme == "shift"),
              url.host?.lowercased() == "room",
              let comps = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
            return nil
        }

        let query = Dictionary(
            (comps.queryItems ?? []).compactMap { item -> (String, String)? in
                guard let val = item.value, !val.isEmpty else { return nil }
                return (item.name.lowercased(), val)
            },
            uniquingKeysWith: { first, _ in first }
        )

        guard let rawCode = query["code"] else { return nil }
        let code = normalizeRoomCode(rawCode)
        let key = query["key"].flatMap { symmetricKey(fromBase64URL: $0) != nil ? $0 : nil }
        let relay = sanitizeRelayURL(query["relay"])
        return (code, key, relay)
    }

    static func sanitizeRelayURL(_ raw: String?) -> String? {
        guard let raw else { return nil }
        var trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        if trimmed.hasPrefix("https://") {
            trimmed = "wss://" + trimmed.dropFirst("https://".count)
        } else if trimmed.hasPrefix("http://") {
            trimmed = "ws://" + trimmed.dropFirst("http://".count)
        }
        while trimmed.hasSuffix("/") {
            trimmed.removeLast()
        }
        guard let url = URL(string: trimmed),
              let scheme = url.scheme?.lowercased(),
              (scheme == "wss" || scheme == "ws"),
              url.host?.isEmpty == false else {
            return nil
        }
        return trimmed
    }

    static func base64URLEncode(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    static func base64URLDecode(_ string: String) -> Data? {
        var b64 = string
            .replacingOccurrences(of: "-", with: "+")
            .replacingOccurrences(of: "_", with: "/")
        let remainder = b64.count % 4
        if remainder > 0 {
            b64 += String(repeating: "=", count: 4 - remainder)
        }
        return Data(base64Encoded: b64)
    }
}
