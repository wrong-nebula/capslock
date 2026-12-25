import CryptoKit
import Foundation

/// Real OBS Studio WebSocket v5 client (`ws://127.0.0.1:4455`).
/// Supports optional SHA-256 challenge/salt authentication (password stored in Keychain),
/// `SaveReplayBuffer`, `StartReplayBuffer`, `GetSceneList`, and `SetCurrentProgramScene`.
struct OBSWebSocketService: Sendable {
    struct OBSResponse: Sendable {
        let ok: Bool
        let message: String
        let scenes: [String]
    }

    func saveReplayBuffer(password: String?) async -> OBSResponse {
        await executeRequest(requestType: "SaveReplayBuffer", requestData: nil, password: password)
    }

    func startReplayBuffer(password: String?) async -> OBSResponse {
        await executeRequest(requestType: "StartReplayBuffer", requestData: nil, password: password)
    }

    func fetchSceneList(password: String?) async -> OBSResponse {
        await executeRequest(requestType: "GetSceneList", requestData: nil, password: password)
    }

    func switchScene(named sceneName: String, password: String?) async -> OBSResponse {
        await executeRequest(
            requestType: "SetCurrentProgramScene",
            requestData: ["sceneName": sceneName],
            password: password
        )
    }

    private func executeRequest(
        requestType: String,
        requestData: [String: Any]?,
        password: String?
    ) async -> OBSResponse {
        guard let url = URL(string: "ws://127.0.0.1:4455") else {
            return OBSResponse(ok: false, message: "Invalid OBS URL", scenes: [])
        }

        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 3.0
        let session = URLSession(configuration: config)
        let task = session.webSocketTask(with: url)
        task.resume()
        defer {
            task.cancel(with: .normalClosure, reason: nil)
            session.invalidateAndCancel()
        }

        do {
            // 1. Receive Hello (op = 0)
            let helloMsg = try await task.receive()
            guard let helloJSON = decodeJSONObject(helloMsg),
                  let d = helloJSON["d"] as? [String: Any] else {
                return OBSResponse(ok: false, message: "OBS WebSocket handshake failed", scenes: [])
            }

            // 2. Build Identify (op = 1) with optional SHA-256 authentication
            var identifyData: [String: Any] = ["rpcVersion": 1]
            if let auth = d["authentication"] as? [String: Any],
               let challenge = auth["challenge"] as? String,
               let salt = auth["salt"] as? String {
                guard let pwd = password, !pwd.isEmpty else {
                    return OBSResponse(ok: false, message: "OBS requires WebSocket password (set in Settings)", scenes: [])
                }
                identifyData["authentication"] = computeAuthString(password: pwd, salt: salt, challenge: challenge)
            }

            try await sendJSON(task: task, object: ["op": 1, "d": identifyData])

            // 3. Receive Identified (op = 2)
            let identifiedMsg = try await task.receive()
            guard let identifiedJSON = decodeJSONObject(identifiedMsg),
                  (identifiedJSON["op"] as? Int) == 2 else {
                return OBSResponse(ok: false, message: "OBS authentication rejected — check WebSocket password", scenes: [])
            }

            // 4. Send Request (op = 6)
            let reqID = UUID().uuidString
            var reqDict: [String: Any] = [
                "requestType": requestType,
                "requestId": reqID
            ]
            if let requestData {
                reqDict["requestData"] = requestData
            }
            try await sendJSON(task: task, object: ["op": 6, "d": reqDict])

            // 5. Receive RequestResponse (op = 7)
            let respMsg = try await task.receive()
            guard let respJSON = decodeJSONObject(respMsg),
                  let rd = respJSON["d"] as? [String: Any],
                  let status = rd["requestStatus"] as? [String: Any] else {
                return OBSResponse(ok: false, message: "No response from OBS", scenes: [])
            }

            let ok = (status["result"] as? Bool) ?? false
            var scenes: [String] = []
            if let responseData = rd["responseData"] as? [String: Any],
               let sceneObjs = responseData["scenes"] as? [[String: Any]] {
                scenes = sceneObjs.compactMap { $0["sceneName"] as? String }.reversed()
            }
            let comment = (status["comment"] as? String) ?? (ok ? "OBS \(requestType) OK ✓" : "OBS returned error")
            return OBSResponse(ok: ok, message: comment, scenes: scenes)
        } catch {
            return OBSResponse(ok: false, message: "OBS WebSocket :4455 offline", scenes: [])
        }
    }

    private func computeAuthString(password: String, salt: String, challenge: String) -> String {
        let secretHash = Data(SHA256.hash(data: Data((password + salt).utf8))).base64EncodedString()
        return Data(SHA256.hash(data: Data((secretHash + challenge).utf8))).base64EncodedString()
    }

    private func sendJSON(task: URLSessionWebSocketTask, object: [String: Any]) async throws {
        let data = try JSONSerialization.data(withJSONObject: object, options: [])
        let text = String(data: data, encoding: .utf8) ?? "{}"
        try await task.send(.string(text))
    }

    private func decodeJSONObject(_ message: URLSessionWebSocketTask.Message) -> [String: Any]? {
        let data: Data?
        switch message {
        case .string(let s): data = s.data(using: .utf8)
        case .data(let d): data = d
        @unknown default: data = nil
        }
        guard let data else { return nil }
        return try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    }
}
