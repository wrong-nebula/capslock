import Foundation

/// Auto-imports existing MCP server configurations from Antigravity, Claude Desktop, and Cursor.
/// Redacts all query parameters and auth headers so secrets never surface in the UI or logs.
struct MCPConfigDiscoveryService: Sendable {
    func discoverInstalledServers() -> [DiscoveredMCPServer] {
        let home = FileManager.default.homeDirectoryForCurrentUser
        let sources: [(label: String, url: URL)] = [
            ("Antigravity", home.appendingPathComponent(".gemini/config/mcp_config.json")),
            ("Claude Desktop", home.appendingPathComponent("Library/Application Support/Claude/claude_desktop_config.json")),
            ("Cursor", home.appendingPathComponent(".cursor/mcp.json"))
        ]

        var results: [DiscoveredMCPServer] = []
        var seenIDs: Set<String> = []

        for source in sources {
            guard let data = try? Data(contentsOf: source.url),
                  let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let servers = root["mcpServers"] as? [String: Any] else {
                continue
            }

            for (name, rawValue) in servers {
                guard let config = rawValue as? [String: Any] else { continue }
                let uniqueID = "\(source.label.lowercased())-\(name.lowercased())"
                guard !seenIDs.contains(uniqueID) else { continue }
                seenIDs.insert(uniqueID)

                let transport: String
                let summary: String

                if let rawURL = (config["serverUrl"] as? String) ?? (config["url"] as? String) {
                    transport = "Streamable HTTP"
                    summary = sanitizeURL(rawURL)
                } else if let cmd = config["command"] as? String {
                    transport = "stdio"
                    let args = (config["args"] as? [String]) ?? []
                    summary = sanitizeCommandArgs(command: cmd, args: args)
                } else {
                    transport = "MCP"
                    summary = "Configured server"
                }

                results.append(
                    DiscoveredMCPServer(
                        id: uniqueID,
                        name: name,
                        sourceLabel: source.label,
                        transport: transport,
                        targetSummary: summary
                    )
                )
            }
        }

        return results.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
    }

    func sanitizeCommandArgs(command: String, args: [String]) -> String {
        let secretFlagKeywords = ["key", "token", "secret", "pass", "auth", "bearer", "cookie", "cred"]
        let secretValuePrefixes = ["sk-", "ghp_", "gho_", "ghu_", "xoxb-", "xoxp-", "aiza", "bearer ", "eyj"]

        var cleanArgs: [String] = []
        var redactNext = false

        for arg in args.prefix(6) {
            let lower = arg.lowercased()
            if redactNext {
                cleanArgs.append("[redacted]")
                redactNext = false
                continue
            }

            let hasSecretPrefix = secretValuePrefixes.contains { lower.hasPrefix($0) }
            let hasSecretKeyword = secretFlagKeywords.contains { lower.contains($0) }

            if hasSecretPrefix {
                cleanArgs.append("[redacted]")
            } else if hasSecretKeyword {
                cleanArgs.append("[redacted]")
                // If this was a standalone flag like `--api-key` without `=`, the next arg holds the secret!
                if !arg.contains("=") {
                    redactNext = true
                }
            } else {
                cleanArgs.append(arg)
            }
        }
        return ([command] + cleanArgs.prefix(3)).joined(separator: " ")
    }

    func sanitizeURL(_ raw: String) -> String {
        guard var components = URLComponents(string: raw) else {
            return "remote-mcp"
        }
        // Strip query parameters, fragments, and credentials (often hold API keys / OAuth tokens)
        components.query = nil
        components.fragment = nil
        components.user = nil
        components.password = nil
        return components.string ?? "remote-mcp"
    }
}
