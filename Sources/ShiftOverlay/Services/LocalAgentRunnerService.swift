import Foundation

/// Real local AI CLI agent runner for Claude Code (`claude`), OpenAI Codex (`codex`),
/// and Gemini CLI (`gemini`) — turns CAPSLOCK's Agent Mesh from a demo ticker into a real
/// multi-vendor execution cockpit with live stdout capture & safe timeout bounds.
struct LocalAgentRunnerService: Sendable {
    struct DetectedCLI: Identifiable, Sendable, Equatable {
        let vendor: AgentVendor
        let binaryName: String
        let executablePath: String
        var id: String { "\(vendor.rawValue)-\(binaryName)" }
    }

    struct ExecutionResult: Sendable {
        let ok: Bool
        let binaryName: String
        let summary: String
        let exitCode: Int32
    }

    func detectInstalledCLIs() -> [DetectedCLI] {
        let mappings: [(AgentVendor, String)] = [
            (.claude, "claude"),
            (.chatgpt, "codex"),
            (.gemini, "gemini")
        ]
        var found: [DetectedCLI] = []
        for (vendor, bin) in mappings {
            if let path = resolveBinary(named: bin) {
                found.append(DetectedCLI(vendor: vendor, binaryName: bin, executablePath: path))
            }
        }
        return found
    }

    func resolveBinary(named name: String) -> String? {
        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser.path
        var dirs = [
            "/opt/homebrew/bin",
            "/usr/local/bin",
            "\(home)/.local/bin",
            "\(home)/.bun/bin",
            "\(home)/.cargo/bin"
        ]
        if let envPath = ProcessInfo.processInfo.environment["PATH"] {
            dirs.append(contentsOf: envPath.split(separator: ":").map(String.init))
        }
        // Also probe NVM node bin directories if present
        let nvmDir = "\(home)/.nvm/versions/node"
        if let versions = try? fm.contentsOfDirectory(atPath: nvmDir) {
            for v in versions.sorted(by: >) {
                dirs.append("\(nvmDir)/\(v)/bin")
            }
        }
        for dir in dirs {
            let candidate = "\(dir)/\(name)"
            if fm.isExecutableFile(atPath: candidate) {
                return candidate
            }
        }
        return nil
    }

    /// Runs a real non-interactive prompt via the installed vendor CLI (`claude -p`, `gemini -p`, `codex exec`).
    func runTask(vendor: AgentVendor, prompt: String, timeoutSeconds: Double = 35) async -> ExecutionResult? {
        let binaryName: String
        let args: [String]
        switch vendor {
        case .claude:
            binaryName = "claude"
            args = ["-p", prompt, "--output-format", "text"]
        case .gemini:
            binaryName = "gemini"
            args = ["-p", prompt]
        case .chatgpt:
            binaryName = "codex"
            args = ["exec", prompt]
        default:
            return nil
        }

        guard let execPath = resolveBinary(named: binaryName) else {
            return nil
        }

        return await Task.detached(priority: .utility) {
            let proc = Process()
            proc.executableURL = URL(fileURLWithPath: execPath)
            proc.arguments = args
            let stdout = Pipe()
            let stderr = Pipe()
            proc.standardOutput = stdout
            proc.standardError = stderr

            do {
                try proc.run()
            } catch {
                return ExecutionResult(ok: false, binaryName: binaryName, summary: "Failed to launch \(binaryName): \(error.localizedDescription)", exitCode: -1)
            }

            let deadline = Date().addingTimeInterval(timeoutSeconds)
            while proc.isRunning && Date() < deadline {
                try? await Task.sleep(for: .milliseconds(150))
            }
            if proc.isRunning {
                proc.terminate()
                return ExecutionResult(ok: false, binaryName: binaryName, summary: "\(binaryName) timed out after \(Int(timeoutSeconds))s", exitCode: -2)
            }

            let outData = stdout.fileHandleForReading.readDataToEndOfFile()
            let errData = stderr.fileHandleForReading.readDataToEndOfFile()
            let outStr = (String(data: outData, encoding: .utf8) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let errStr = (String(data: errData, encoding: .utf8) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)

            let rawSummary = outStr.isEmpty ? errStr : outStr
            let cleanSummary = rawSummary
                .replacingOccurrences(of: "\n", with: " ")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            let clipped = cleanSummary.isEmpty
                ? "\(binaryName) completed (exit \(proc.terminationStatus))"
                : String(cleanSummary.prefix(180))

            return ExecutionResult(
                ok: proc.terminationStatus == 0,
                binaryName: binaryName,
                summary: clipped,
                exitCode: proc.terminationStatus
            )
        }.value
    }
}
