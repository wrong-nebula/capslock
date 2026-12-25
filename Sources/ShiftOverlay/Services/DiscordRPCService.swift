import Darwin
import Foundation

/// Lightweight local Discord Rich Presence IPC client (Unix domain socket `discord-ipc-0..9`).
/// Broadcasts your live SHIFT game/world activity to Discord with zero external dependencies.
struct DiscordRPCService: Sendable {
    // Public SHIFT Rich Presence application ID placeholder (replaceable in ~/.config/shift/social_graph.json)
    private let defaultClientID = "1214950123456789012"

    func findDiscordIPCSocketPath() -> String? {
        let bases = [
            ProcessInfo.processInfo.environment["TMPDIR"],
            "/tmp",
            NSTemporaryDirectory()
        ].compactMap { $0?.trimmingCharacters(in: CharacterSet(charactersIn: "/")) }

        for base in bases {
            for idx in 0..<10 {
                let path = "/\(base)/discord-ipc-\(idx)"
                if FileManager.default.fileExists(atPath: path) {
                    return path
                }
            }
        }
        return nil
    }

    var isDiscordIPCAvailable: Bool {
        findDiscordIPCSocketPath() != nil
    }

    /// Best-effort single-shot IPC handshake + SET_ACTIVITY push so Discord displays your current game/world.
    @discardableResult
    func pushActivity(details: String, state: String) -> Bool {
        guard let socketPath = findDiscordIPCSocketPath() else { return false }

        let fd = socket(AF_UNIX, SOCK_STREAM, 0)
        guard fd >= 0 else { return false }
        defer { close(fd) }

        var tv = timeval(tv_sec: 1, tv_usec: 0)
        setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))
        setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))

        var addr = sockaddr_un()
        addr.sun_family = sa_family_t(AF_UNIX)
        let maxPathLen = MemoryLayout.size(ofValue: addr.sun_path)
        let bytes = Array(socketPath.utf8)
        guard bytes.count < maxPathLen else { return false }
        withUnsafeMutablePointer(to: &addr.sun_path) { ptr in
            ptr.withMemoryRebound(to: UInt8.self, capacity: maxPathLen) { buf in
                for i in 0..<bytes.count {
                    buf[i] = bytes[i]
                }
                buf[bytes.count] = 0
            }
        }

        let addrLen = socklen_t(MemoryLayout<sockaddr_un>.size)
        let connected = withUnsafePointer(to: &addr) { ptr in
            ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
                Darwin.connect(fd, sockPtr, addrLen)
            }
        }
        guard connected == 0 else { return false }

        // Frame 1: Handshake (op = 0)
        let handshake: [String: Any] = ["v": 1, "client_id": defaultClientID]
        guard sendFrame(fd: fd, opcode: 0, payload: handshake) else { return false }

        // Read handshake ack briefly (non-blocking tolerance)
        var ackBuf = [UInt8](repeating: 0, count: 512)
        _ = read(fd, &ackBuf, ackBuf.count)

        // Frame 2: SET_ACTIVITY (op = 1)
        let activityPayload: [String: Any] = [
            "cmd": "SET_ACTIVITY",
            "args": [
                "pid": Int(ProcessInfo.processInfo.processIdentifier),
                "activity": [
                    "details": details,
                    "state": state,
                    "timestamps": ["start": Int(Date().timeIntervalSince1970)]
                ]
            ],
            "nonce": UUID().uuidString
        ]
        return sendFrame(fd: fd, opcode: 1, payload: activityPayload)
    }

    private func sendFrame(fd: Int32, opcode: UInt32, payload: [String: Any]) -> Bool {
        guard let jsonData = try? JSONSerialization.data(withJSONObject: payload, options: []) else {
            return false
        }
        var frame = Data()
        var op = opcode.littleEndian
        var len = UInt32(jsonData.count).littleEndian
        withUnsafeBytes(of: &op) { frame.append(contentsOf: $0) }
        withUnsafeBytes(of: &len) { frame.append(contentsOf: $0) }
        frame.append(jsonData)

        let written = frame.withUnsafeBytes { raw in
            guard let base = raw.baseAddress else { return -1 }
            return Darwin.write(fd, base, frame.count)
        }
        return written == frame.count
    }
}
