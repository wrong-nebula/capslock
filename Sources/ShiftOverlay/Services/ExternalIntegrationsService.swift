import AppKit
import Foundation
import Network

struct ExternalIntegrationsService: Sendable {
    func isAppInstalled(named appName: String) -> Bool {
        let candidates = [
            "/Applications/\(appName).app",
            FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Applications/\(appName).app").path
        ]
        return candidates.contains { FileManager.default.fileExists(atPath: $0) }
    }

    func probeLocalTCPPort(_ port: UInt16) async -> Bool {
        await withCheckedContinuation { continuation in
            guard let nwPort = NWEndpoint.Port(rawValue: port) else {
                continuation.resume(returning: false)
                return
            }
            let connection = NWConnection(host: "127.0.0.1", port: nwPort, using: .tcp)
            let queue = DispatchQueue(label: "dev.shift.portprobe.\(port)")
            let box = ResumeGuard()

            connection.stateUpdateHandler = { state in
                switch state {
                case .ready:
                    if box.claim() {
                        connection.cancel()
                        continuation.resume(returning: true)
                    }
                case .failed, .cancelled:
                    if box.claim() {
                        continuation.resume(returning: false)
                    }
                default:
                    break
                }
            }

            connection.start(queue: queue)
            queue.asyncAfter(deadline: .now() + 0.35) {
                if box.claim() {
                    connection.cancel()
                    continuation.resume(returning: false)
                }
            }
        }
    }

    /// Sends a real OSC 1.0 UDP packet to VRChat's local OSC receiver (127.0.0.1:9000)
    /// Address: /chatbox/input  [string message, bool sendImmediately, bool notifySFX]
    func sendVRChatOSCChatbox(_ message: String) {
        let data = encodeOSCChatboxPacket(message: message)
        let connection = NWConnection(host: "127.0.0.1", port: 9000, using: .udp)
        let queue = DispatchQueue(label: "dev.shift.vrchat.osc")
        connection.start(queue: queue)
        connection.send(content: data, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }

    @MainActor
    func openURI(_ uri: String) -> Bool {
        guard let url = URL(string: uri) else { return false }
        return NSWorkspace.shared.open(url)
    }

    private func encodeOSCChatboxPacket(message: String) -> Data {
        var packet = Data()
        packet.append(oscPaddedString("/chatbox/input"))
        packet.append(oscPaddedString(",sTT"))
        packet.append(oscPaddedString(message))
        return packet
    }

    private func oscPaddedString(_ string: String) -> Data {
        var bytes = Data(string.utf8)
        bytes.append(0)
        while bytes.count % 4 != 0 {
            bytes.append(0)
        }
        return bytes
    }
}

private final class ResumeGuard: @unchecked Sendable {
    private let lock = NSLock()
    private var resumed = false

    func claim() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        if resumed { return false }
        resumed = true
        return true
    }
}
